export const SITE = {
  name: "Beyond the Pain",
  url: "https://beyondthepain.vercel.app",
  /**
   * Address people can write to about their submissions (e.g. to ask for removal).
   * Leave empty until a real, monitored address exists: the privacy page only
   * shows contact instructions when this is set.
   */
  contactEmail: "ifedolapoajayi0@gmail.com",
  /**
   * Photo/video uploads go to Vercel Blob. They stay switched off until a Blob store
   * is connected to the Vercel project and NEXT_PUBLIC_MEDIA_UPLOADS_ENABLED=true is
   * set, so nobody meets an upload control that can't work.
   */
  mediaUploadsEnabled: process.env.NEXT_PUBLIC_MEDIA_UPLOADS_ENABLED === "true",
};
