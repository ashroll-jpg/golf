// App configuration.
// Paste your Firebase web-app config below (Firebase console → Project settings → Your apps).
// While apiKey is empty the app runs in local DEMO mode: data is saved only in your own browser.
export const CONFIG = {
  tripName: "BOATs Invitational",
  tripYear: 2027,
  // Player IDs with a portrait committed at img/players/<id>.jpg (used when a card has no photo link).
  playerPhotos: ["schro", "d", "ling", "riles", "gnome", "co", "bo", "estas", "jrob", "loge", "coach"],
  firebase: {
    apiKey: "AIzaSyA_FcAHZRG4jhPbOEzFJhD792d06hxTt_8",
    authDomain: "boats-invitational.firebaseapp.com",
    projectId: "boats-invitational",
    appId: "1:167919768975:web:16c24bddb925ad3ee4a7fa",
  },
};
