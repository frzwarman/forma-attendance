// Everything that needs supabase-js, bundled behind the admin layout so the
// public route never downloads the client. Pages reach it through adminContext.
import { isAdmin, signIn, signOut, useSession } from "./auth";
import { adminCheckOut, checkOutAll, fetchAllCheckIns, fetchWinners, signedFileUrl, startSession } from "./checkinsAdmin";
import { fetchWheel, importWheel, removeFromWheel, returnToWheel, spinWheel, updateWheelEntry } from "./draw";
import { fetchMailEndpoint, fetchMailQuota, fetchMailRecipients, sendMails } from "./mailAdmin";
import { fetchOfficials, importOfficials, removeOfficial, saveOfficial } from "./officialsAdmin";
import { saveEventContent, uploadBannerImage, uploadMaterial, uploadPdfPages, uploadProfileImage, uploadSlide, uploadTicket, signedTicketUrl } from "./eventAdmin";
import { closePoll, fetchPollResults, resetPoll, savePoll } from "./evoteAdmin";
import { fetchFeedback, fetchPollHistory } from "./report";
import { saveFormFields, updateSettings, uploadBrandImage } from "./settingsAdmin";

export const adminApi = {
  isAdmin,
  fetchAllCheckIns,
  fetchWinners,
  signedFileUrl,
  adminCheckOut,
  checkOutAll,
  startSession,
  fetchWheel,
  importWheel,
  spinWheel,
  returnToWheel,
  removeFromWheel,
  updateWheelEntry,
  fetchOfficials,
  importOfficials,
  saveOfficial,
  removeOfficial,
  fetchMailRecipients,
  fetchMailEndpoint,
  fetchMailQuota,
  sendMails,
  updateSettings,
  uploadBrandImage,
  saveEventContent,
  uploadPdfPages,
  uploadProfileImage,
  uploadBannerImage,
  uploadSlide,
  uploadMaterial,
  uploadTicket,
  signedTicketUrl,
  saveFormFields,
  fetchPollResults,
  savePoll,
  closePoll,
  resetPoll,
  fetchFeedback,
  fetchPollHistory,
};
export type AdminApi = typeof adminApi;
export { signIn, signOut, useSession };
