# FoodFrame Technical Report

## 1. Project Overview

FoodFrame is a React Native meal journal application implemented with Expo and `expo-sqlite`. The original assignment required a persistent mobile app that supports user registration, login, meal photo capture, descriptions, category browsing, deletion, and editing. Because no starter repository was available, the project was implemented from a clean Expo TypeScript template while preserving the requested technical focus on SQLite-backed persistence.

## 2. Requirements Addressed

- User registration, login, and logout.
- Capture meal photos with the device camera.
- Select existing images from the device media library.
- Add food or drink descriptions.
- Scroll vertically through saved meal logs.
- Browse meal logs by category.
- Edit and update existing logs.
- Delete logs.
- Persist application data with `expo-sqlite`.
- Provide complete README and technical report documentation.

## 3. Expo SQLite Research Summary

The implementation follows Expo's current SQLite guidance by using `SQLiteProvider` to provide a database connection and `useSQLiteContext` to access it from application components. Database work uses asynchronous methods such as `execAsync`, `runAsync`, `getFirstAsync`, and `getAllAsync`. This approach avoids legacy callback-style database access and keeps UI operations compatible with React state updates.

Official documentation consulted:

- Expo SQLite: https://docs.expo.dev/versions/latest/sdk/sqlite/
- Expo ImagePicker: https://docs.expo.dev/versions/latest/sdk/imagepicker/
- Expo Crypto: https://docs.expo.dev/versions/latest/sdk/crypto/

## 4. Database Schema

The SQLite database is named `foodframe.db` and contains two tables.

### users

Stores local authentication records.

- `id`: integer primary key.
- `username`: unique username.
- `password_hash`: SHA-256 password hash.
- `created_at`: creation timestamp.

### meal_logs

Stores meal journal entries.

- `id`: integer primary key.
- `user_id`: owner reference.
- `image_uri`: local URI returned by the camera or library picker.
- `description`: meal description.
- `category`: meal category.
- `created_at`: creation timestamp.
- `updated_at`: update timestamp.

Foreign keys are enabled, and `meal_logs.user_id` references `users.id`.

## 5. Error Identification and Resolution

### Missing starter repository

No source repository URL was provided in the assignment prompt. To resolve this, a new Expo TypeScript application was generated and the required functionality was implemented from scratch.

### Missing persistence layer

The generated Expo template did not contain `expo-sqlite` or database logic. The solution added `expo-sqlite`, initialized the schema with `SQLiteProvider`, and implemented CRUD operations with parameterized SQL statements.

### Missing camera and file-picker functionality

The starter template had no image capture or import workflow. The solution added `expo-image-picker`, permission requests, camera capture, and media-library selection.

### Authentication logic absent

The template had no user model or authentication UI. The solution implemented local registration and login, including username validation, password length validation, unique username checks, and SHA-256 password hashing with `expo-crypto`.

### Data ownership risk

Meal logs need to belong to the signed-in user. All read, update, and delete queries now include the active `user_id`, preventing one local account from viewing or modifying another account's logs.

### Platform permission gaps

Camera and photo-library permissions were added to `app.json` for Android and iOS. Runtime permission requests are also handled before launching the camera or picker.

### Expo package version mismatch

An initial direct `npm install` selected incompatible major versions for `expo-sqlite`, `expo-image-picker`, and `expo-crypto`. `expo-doctor` reported the mismatch against Expo SDK 54. The issue was resolved by reinstalling those modules with `npx expo install`, which selected SDK-compatible versions.

### Web bundling failure for Expo SQLite

The Web export initially failed because Metro could not resolve `wa-sqlite.wasm` from `expo-sqlite`. A `metro.config.js` file was added to include `wasm` in Metro asset extensions and to provide COOP/COEP headers needed by the SQLite Web worker environment.

## 6. Implemented Enhancements

- Category chips for fast meal classification.
- Category filter bar for browsing specific meal types.
- Edit mode that pre-fills the selected meal entry.
- Empty-state messaging for new users.
- Mobile-first card interface with image previews.
- Password hashing instead of plain-text password storage.
- Write-ahead logging and foreign key enforcement during database initialization.

## 7. Validation Performed

The project was validated with TypeScript:

```bash
npx tsc --noEmit
```

Result: no TypeScript errors.

Expo dependency validation was also performed:

```bash
npx expo-doctor
```

Result: all 17 checks passed.

Web bundling was validated:

```bash
npx expo export --platform web
```

Result: export completed successfully and emitted the SQLite wasm asset.

A browser smoke test was performed at `http://localhost:8081`. The app loaded successfully, a test account was registered, the authenticated meal-log screen opened, and no browser console errors or warnings were reported.

The recommended manual test plan is documented in `README.md` and covers registration, login, logout, adding entries through both image sources, category filtering, editing, deleting, and persistence after restart.

## 8. Limitations

This project is designed for local academic demonstration. It does not implement production-grade authentication, encrypted database storage, remote backup, push synchronization, or server-side account recovery. In a production system, authentication should be moved to a secure backend or identity provider, and sensitive data should be handled with stronger platform security controls.

## 9. Conclusion

FoodFrame satisfies the assignment requirements by providing a complete Expo React Native application backed by `expo-sqlite`. The final implementation includes local authentication, persistent meal logging, camera and image-library integration, category browsing, edit and delete workflows, and complete documentation for installation, testing, and review.
