# Set up the Osh and Nobi Budget

You do this once. It uses Firebase's free Spark plan, so no payment card is needed.

## 1. Create the Firebase project
1. Go to https://console.firebase.google.com and choose **Create a project**. Use a new project, not the one for your Class Record app, so the two never share rules or data.
2. Open **Authentication**, choose **Get started**, then turn on **Google** under Sign-in method.
3. Open **Firestore Database**, choose **Create database**, pick a location near you (such as `asia-southeast1`), and start in **production mode**.

## 2. Allow only your two accounts
1. In Firestore, open the **Rules** tab.
2. Replace everything there with the contents of `firestore.rules`.
3. Change `OSH_EMAIL@gmail.com` and `NOBI_EMAIL@gmail.com` to your real Google emails, **in lowercase**.
4. Press **Publish**.

## 3. Connect the app
1. Open **Project settings** (gear icon), then **Your apps**, and add a **Web app**.
2. Copy the values it shows into `firebase-config.js`, between the quote marks. These values are safe to publish; the rules from step 2 protect your data.

## 4. Put it online
**GitHub Pages**
1. Create a repository and upload every file in this folder.
2. In the repository, open **Settings**, then **Pages**, and publish from the `main` branch.
3. In Firebase, open **Authentication**, **Settings**, **Authorized domains**, and add your address, such as `yourname.github.io` (no `https://` and nothing after `.io`).

**Never upload `budget-2026-data.json` to GitHub.** It has your real salary and debts.

## 5. Bring in your data
1. Open the site and sign in.
2. Choose `budget-2026-data.json`. Only one of you needs to do this.
3. Check: December 7, 2026 for Nobi should say **Over by ₱315**.

## 6. Test that it is private
Open the site in a private window and sign in with a third Google account. It must say **This account isn't on the list**. If you see your budget instead, recheck step 2 before using the app.

## 7. Add it to your phones
- **iPhone (Safari):** Share, then **Add to Home Screen**.
- **Android (Chrome):** menu, then **Add to Home screen**.

## Good to know
- **Backups:** Settings, then **Save a backup**. Do this now and then, and before any big change.
- **Updating the app later:** replace the files, but keep your own `firebase-config.js`.
- **Without step 3**, the app runs in trial mode and saves only on that device.

## Files
| File | What it does |
|---|---|
| `index.html`, `styles.css` | Page and design |
| `app.js` | Screens and buttons |
| `core.js` | Budget math |
| `store.js` | Saving and syncing with Firebase |
| `firebase-config.js` | Your Firebase settings |
| `firestore.rules` | Who can open the data (paste into Firebase) |
