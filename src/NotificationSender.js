import { doc, getDoc, collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from './firebase';
import { PUSH_GATEWAY_URL } from './config';

const GATEWAY_URL = PUSH_GATEWAY_URL;

/**
 * Universal Notification Dispatcher
 * Sends push notifications to:
 * 1. PWA / Browser Web Push (VAPID via Arada Push Gateway) - wakes closed browsers!
 * 2. Mobile Expo Push Tokens (via Arada Push Gateway & direct fallback)
 * 3. Mobile FCM Tokens
 */
export const NotificationSender = {
  /**
   * Dispatches push notification across Web and Mobile targets.
   *
   * @param {Object} params
   * @param {string} params.title - Notification title
   * @param {string} params.body - Notification body text
   * @param {Object} [params.data] - Custom payload data (routes, IDs)
   * @param {string[]} [params.recipientIds] - User or student IDs to resolve from Firestore
   * @param {Array} [params.subscriptions] - Direct W3C Web Push subscriptions
   * @param {string[]} [params.expoTokens] - Direct Expo Push tokens
   * @param {string} [params.icon] - Notification icon URL
   */
  sendNotification: async ({
    title,
    body,
    data = {},
    recipientIds = [],
    subscriptions = [],
    expoTokens = [],
    icon = '/assets/images/icon.png',
  }) => {
    const finalSubscriptions = [...subscriptions];
    const finalTokens = [...expoTokens];

    // 1. Resolve recipients from Firestore if IDs were supplied
    if (Array.isArray(recipientIds) && recipientIds.length > 0) {
      for (const uid of recipientIds) {
        if (!uid) continue;
        try {
          // Check 'users' collection first
          let snap = await getDoc(doc(db, 'users', uid));
          if (!snap.exists()) {
            // Fallback to 'students' collection
            snap = await getDoc(doc(db, 'students', uid));
          }

          if (snap.exists()) {
            const userData = snap.data();
            if (userData.webPushSubscription) {
              finalSubscriptions.push(userData.webPushSubscription);
            }
            if (userData.expoPushToken) {
              finalTokens.push(userData.expoPushToken);
            }

            // If this is a student and has parentId, also resolve parent's tokens
            if (userData.parentId && userData.parentId !== uid) {
              try {
                const parentSnap = await getDoc(doc(db, 'users', userData.parentId));
                if (parentSnap.exists()) {
                  const pData = parentSnap.data();
                  if (pData.webPushSubscription) finalSubscriptions.push(pData.webPushSubscription);
                  if (pData.expoPushToken) finalTokens.push(pData.expoPushToken);
                }
              } catch (pErr) {
                console.log('Parent resolution notice:', pErr.message);
              }
            }
          }
        } catch (resolveErr) {
                      // In-App Notification record for mobile inbox
            try {
              await addDoc(collection(db, 'notifications'), {
                userId: uid,
                title,
                message: body,
                data,
                type: data?.type || 'chat',
                senderId: data?.senderId || 'director',
                isRead: false,
                createdAt: serverTimestamp()
              });
            } catch (inAppErr) {
              console.warn('In-app notification notice:', inAppErr.message);
            }
          console.log(`Failed resolving user ${uid}:`, resolveErr.message);
        }
      }
    }

    const uniqueSubscriptions = Array.from(new Set(finalSubscriptions.filter(Boolean)));
    const uniqueTokens = Array.from(new Set(finalTokens.filter(Boolean)));

    if (uniqueSubscriptions.length === 0 && uniqueTokens.length === 0) {
      console.log('ℹ️ No push targets found for notification:', title);
      return { success: false, reason: 'No tokens or subscriptions found' };
    }

    let gatewaySuccess = false;

    // 2. Dispatch via Arada Push Gateway (handles both Web Push and Server-side Expo/FCM)
    try {
      const response = await fetch(GATEWAY_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          subscriptions: uniqueSubscriptions,
          tokens: uniqueTokens,
          title,
          body,
          data,
          icon,
        }),
      });

      if (response.ok) {
        const resData = await response.json();
        gatewaySuccess = true;
        console.log('✅ Dispatched via Arada Push Gateway:', resData);
        return { success: true, ...resData };
      }
    } catch (gatewayErr) {
      console.warn('Arada Push Gateway unavailable, trying fallback:', gatewayErr.message);
    }

    // 3. Fallback for Expo tokens if gateway is offline
    const expoOnlyTokens = uniqueTokens.filter((t) => typeof t === 'string' && t.startsWith('ExponentPushToken'));
    if (!gatewaySuccess && expoOnlyTokens.length > 0) {
      try {
        const tickets = expoOnlyTokens.map((t) => ({
          to: t,
          sound: 'default',
          title,
          body,
          data,
        }));

        await fetch('https://exp.host/--/api/v2/push/send', {
          method: 'POST',
          headers: {
            'Accept': 'application/json',
            'Accept-encoding': 'gzip, deflate',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(tickets),
        });
        console.log('✅ Fallback Expo push sent directly!');
        return { success: true, fallback: true };
      } catch (expoFallbackErr) {
        console.error('Expo fallback error:', expoFallbackErr.message);
      }
    }

    return { success: gatewaySuccess };
  },
};
