/**
 * 🚨 Web Cloudinary Media Upload Service 🚨
 */
const CLOUDINARY_URL = 'https://api.cloudinary.com/v1_1/dw8lean7u/auto/upload';
const UPLOAD_PRESET = 'arada edu';

export const CloudinaryService = {
  
  // እዚህ ጋር 'file' የሚቀበለው ከ HTML <input type="file" /> የሚመጣውን ዶክመንት ነው
  uploadMedia: async (file) => {
    try {
      const data = new FormData();
      data.append('file', file);
      data.append('upload_preset', UPLOAD_PRESET);
      data.append('folder', 'arada_news_feed');

      const response = await fetch(CLOUDINARY_URL, {
        method: 'POST',
        body: data,
      });

      const responseData = await response.json();

      if (responseData.secure_url) {
        return { success: true, url: responseData.secure_url, type: responseData.resource_type };
      } else {
        throw new Error('Upload failed');
      }
      
    } catch (error) {
      console.error("Cloudinary Web Upload Error:", error);
      return { success: false, error: error.message };
    }
  }
};