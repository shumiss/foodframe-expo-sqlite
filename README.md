# FoodFrame: Expo SQLite Meal Journal

FoodFrame is a React Native application built with Expo. It demonstrates persistent local storage with `expo-sqlite` through a meal journal workflow: users register, sign in, capture or import food photos, describe each meal, filter logs by category, edit entries, and delete entries.

## Features

- Local user registration and login.
- SHA-256 password hashing with `expo-crypto`.
- SQLite persistence through Expo's modern `SQLiteProvider` and `useSQLiteContext` APIs.
- Camera capture and file selection with `expo-image-picker`.
- Meal log create, read, update, and delete operations.
- Category filtering for Breakfast, Lunch, Dinner, Snack, and Drink.
- Mobile-first interface with vertically scrollable meal cards.

## Technology Stack

- Expo SDK 54
- React 19
- React Native 0.81
- TypeScript
- `expo-sqlite`
- `expo-image-picker`
- `expo-crypto`
- `react-native-web` and `react-dom` for browser-based review

## Installation

```bash
npm install
```

## Running the Application

Start the Expo development server:

```bash
npm start
```

Then open the project in Expo Go, an Android emulator, or an iOS simulator. Platform-specific commands are also available:

```bash
npm run android
npm run ios
npm run web
```

## Testing and Verification

Run TypeScript validation:

```bash
npx tsc --noEmit
```

Recommended manual test flow:

1. Register a new account with a username of at least three characters and a password of at least six characters.
2. Log out and log back in with the same credentials.
3. Add a meal using the camera.
4. Add another meal using the image library.
5. Change categories and verify that category filters show the correct entries.
6. Edit a meal description, category, or image.
7. Delete a meal and verify it is removed from the list.
8. Restart the app and confirm that user and meal data persist.

## SQLite Design

The database is initialized in `App.tsx` through `SQLiteProvider`:

- `users`: stores local account records.
- `meal_logs`: stores meal images, descriptions, categories, timestamps, and a foreign key to the owning user.

The application enables `PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL` during initialization. Meal logs are scoped to the signed-in user, and deleting a user would cascade to that user's meal logs.

`metro.config.js` includes `.wasm` support for Expo SQLite on Web, because the Web implementation loads `wa-sqlite.wasm`.

## Important Notes

This is a local-first academic project. It is suitable for demonstrating Expo SQLite persistence and application state management, but it is not a production authentication system. A production application should use a server-backed authentication provider, stronger password handling, secure session storage, and cloud backup or synchronization.

## References

- [Expo SQLite documentation](https://docs.expo.dev/versions/latest/sdk/sqlite/)
- [Expo ImagePicker documentation](https://docs.expo.dev/versions/latest/sdk/imagepicker/)
- [Expo Crypto documentation](https://docs.expo.dev/versions/latest/sdk/crypto/)
