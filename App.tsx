import { StatusBar } from 'expo-status-bar';
import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import * as SQLite from 'expo-sqlite';
import { useSQLiteContext, SQLiteProvider } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

type User = {
  id: number;
  username: string;
};

type MealLog = {
  id: number;
  user_id: number;
  image_uri: string;
  description: string;
  category: string;
  created_at: string;
  updated_at: string;
};

type MealDraft = {
  imageUri: string;
  description: string;
  category: string;
};

const categories = ['Breakfast', 'Lunch', 'Dinner', 'Snack', 'Drink'];
const emptyDraft: MealDraft = { imageUri: '', description: '', category: categories[0] };

async function initializeDatabase(db: SQLite.SQLiteDatabase) {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS meal_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      image_uri TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);
}

async function hashPassword(password: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, password);
}

function formatDate(value: string) {
  return new Date(value.replace(' ', 'T')).toLocaleString();
}

function AppContent() {
  const db = useSQLiteContext();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [logs, setLogs] = useState<MealLog[]>([]);
  const [filter, setFilter] = useState('All');
  const [draft, setDraft] = useState<MealDraft>(emptyDraft);
  const [editingLog, setEditingLog] = useState<MealLog | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const visibleLogs = useMemo(
    () => (filter === 'All' ? logs : logs.filter((log) => log.category === filter)),
    [filter, logs],
  );

  const loadLogs = useCallback(async () => {
    if (!currentUser) {
      setLogs([]);
      return;
    }

    const rows = await db.getAllAsync<MealLog>(
      `SELECT * FROM meal_logs WHERE user_id = ? ORDER BY datetime(created_at) DESC, id DESC;`,
      [currentUser.id],
    );
    setLogs(rows);
  }, [currentUser, db]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const showMessage = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
      return;
    }
    Alert.alert(title, message);
  };

  const resetAuthForm = () => {
    setUsername('');
    setPassword('');
  };

  const submitAuth = async () => {
    const cleanUsername = username.trim();
    if (cleanUsername.length < 3 || password.length < 6) {
      showMessage('Check your details', 'Username must be at least 3 characters and password at least 6 characters.');
      return;
    }

    const passwordHash = await hashPassword(password);

    if (mode === 'register') {
      const existing = await db.getFirstAsync<User>('SELECT id, username FROM users WHERE username = ?;', [
        cleanUsername,
      ]);
      if (existing) {
        showMessage('Account exists', 'Please sign in with this username or choose another one.');
        return;
      }

      await db.runAsync('INSERT INTO users (username, password_hash) VALUES (?, ?);', [cleanUsername, passwordHash]);
    }

    const user = await db.getFirstAsync<User>(
      'SELECT id, username FROM users WHERE username = ? AND password_hash = ?;',
      [cleanUsername, passwordHash],
    );

    if (!user) {
      showMessage('Sign in failed', 'The username or password is incorrect.');
      return;
    }

    setCurrentUser(user);
    resetAuthForm();
  };

  const requestImage = async (source: 'camera' | 'library') => {
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      showMessage('Permission required', 'Please grant media permission to add a meal photo.');
      return;
    }

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ allowsEditing: true, aspect: [4, 3], quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({
            allowsEditing: true,
            aspect: [4, 3],
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            quality: 0.8,
          });

    if (!result.canceled) {
      setDraft((current) => ({ ...current, imageUri: result.assets[0].uri }));
    }
  };

  const startEdit = (log: MealLog) => {
    setEditingLog(log);
    setDraft({
      imageUri: log.image_uri,
      description: log.description,
      category: log.category,
    });
  };

  const resetDraft = () => {
    setDraft(emptyDraft);
    setEditingLog(null);
  };

  const saveMealLog = async () => {
    if (!currentUser) {
      return;
    }

    if (!draft.imageUri || draft.description.trim().length < 2) {
      showMessage('Meal photo needed', 'Add a photo and a short description before saving.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingLog) {
        await db.runAsync(
          `UPDATE meal_logs
           SET image_uri = ?, description = ?, category = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = ? AND user_id = ?;`,
          [draft.imageUri, draft.description.trim(), draft.category, editingLog.id, currentUser.id],
        );
      } else {
        await db.runAsync(
          `INSERT INTO meal_logs (user_id, image_uri, description, category)
           VALUES (?, ?, ?, ?);`,
          [currentUser.id, draft.imageUri, draft.description.trim(), draft.category],
        );
      }

      resetDraft();
      await loadLogs();
    } finally {
      setIsSaving(false);
    }
  };

  const deleteLog = async (log: MealLog) => {
    const remove = async () => {
      if (!currentUser) {
        return;
      }
      await db.runAsync('DELETE FROM meal_logs WHERE id = ? AND user_id = ?;', [log.id, currentUser.id]);
      await loadLogs();
    };

    if (Platform.OS === 'web') {
      if (window.confirm('Delete this meal log?')) {
        await remove();
      }
      return;
    }

    Alert.alert('Delete meal', 'This action cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: remove },
    ]);
  };

  const logout = () => {
    setCurrentUser(null);
    setFilter('All');
    resetDraft();
  };

  if (!currentUser) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.authScreen}>
          <View style={styles.brandBlock}>
            <Text style={styles.kicker}>SQLite meal journal</Text>
            <Text style={styles.title}>FoodFrame</Text>
            <Text style={styles.subtitle}>Capture meals, tag categories, and keep the whole journal on device.</Text>
          </View>

          <View style={styles.authPanel}>
            <View style={styles.modeRow}>
              <Pressable
                style={[styles.modeButton, mode === 'login' && styles.modeButtonActive]}
                onPress={() => setMode('login')}
              >
                <Text style={[styles.modeText, mode === 'login' && styles.modeTextActive]}>Login</Text>
              </Pressable>
              <Pressable
                style={[styles.modeButton, mode === 'register' && styles.modeButtonActive]}
                onPress={() => setMode('register')}
              >
                <Text style={[styles.modeText, mode === 'register' && styles.modeTextActive]}>Register</Text>
              </Pressable>
            </View>

            <TextInput
              autoCapitalize="none"
              placeholder="Username"
              placeholderTextColor="#78808f"
              style={styles.input}
              value={username}
              onChangeText={setUsername}
            />
            <TextInput
              placeholder="Password"
              placeholderTextColor="#78808f"
              secureTextEntry
              style={styles.input}
              value={password}
              onChangeText={setPassword}
            />
            <Pressable style={styles.primaryButton} onPress={submitAuth}>
              <Text style={styles.primaryButtonText}>{mode === 'login' ? 'Sign in' : 'Create account'}</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
        <StatusBar style="dark" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        data={visibleLogs}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View>
            <View style={styles.header}>
              <View>
                <Text style={styles.kicker}>Welcome, {currentUser.username}</Text>
                <Text style={styles.title}>Meal Log</Text>
              </View>
              <Pressable style={styles.secondaryButton} onPress={logout}>
                <Text style={styles.secondaryButtonText}>Logout</Text>
              </Pressable>
            </View>

            <View style={styles.editor}>
              <View style={styles.imageSlot}>
                {draft.imageUri ? (
                  <Image source={{ uri: draft.imageUri }} style={styles.previewImage} />
                ) : (
                  <Text style={styles.imageSlotText}>No photo selected</Text>
                )}
              </View>

              <View style={styles.photoActions}>
                <Pressable style={styles.toolButton} onPress={() => requestImage('camera')}>
                  <Text style={styles.toolButtonText}>Camera</Text>
                </Pressable>
                <Pressable style={styles.toolButton} onPress={() => requestImage('library')}>
                  <Text style={styles.toolButtonText}>Library</Text>
                </Pressable>
              </View>

              <TextInput
                multiline
                placeholder="What did you eat or drink?"
                placeholderTextColor="#78808f"
                style={[styles.input, styles.textArea]}
                value={draft.description}
                onChangeText={(text) => setDraft((current) => ({ ...current, description: text }))}
              />

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {categories.map((category) => (
                  <Pressable
                    key={category}
                    style={[styles.chip, draft.category === category && styles.chipActive]}
                    onPress={() => setDraft((current) => ({ ...current, category }))}
                  >
                    <Text style={[styles.chipText, draft.category === category && styles.chipTextActive]}>
                      {category}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <View style={styles.editorActions}>
                {editingLog && (
                  <Pressable style={styles.secondaryButton} onPress={resetDraft}>
                    <Text style={styles.secondaryButtonText}>Cancel</Text>
                  </Pressable>
                )}
                <Pressable style={styles.primaryButton} onPress={saveMealLog} disabled={isSaving}>
                  <Text style={styles.primaryButtonText}>{editingLog ? 'Update log' : 'Save log'}</Text>
                </Pressable>
              </View>
            </View>

            <Text style={styles.sectionTitle}>Browse by category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
              {['All', ...categories].map((category) => (
                <Pressable
                  key={category}
                  style={[styles.filterChip, filter === category && styles.filterChipActive]}
                  onPress={() => setFilter(category)}
                >
                  <Text style={[styles.filterChipText, filter === category && styles.filterChipTextActive]}>
                    {category}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>No meals yet</Text>
            <Text style={styles.emptyText}>Take a photo or choose one from your library to start your journal.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.logCard}>
            <Image source={{ uri: item.image_uri }} style={styles.logImage} />
            <View style={styles.logBody}>
              <View style={styles.cardHeader}>
                <Text style={styles.categoryBadge}>{item.category}</Text>
                <Text style={styles.dateText}>{formatDate(item.created_at)}</Text>
              </View>
              <Text style={styles.description}>{item.description}</Text>
              <View style={styles.cardActions}>
                <Pressable style={styles.smallButton} onPress={() => startEdit(item)}>
                  <Text style={styles.smallButtonText}>Edit</Text>
                </Pressable>
                <Pressable style={[styles.smallButton, styles.dangerButton]} onPress={() => deleteLog(item)}>
                  <Text style={[styles.smallButtonText, styles.dangerText]}>Delete</Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}
      />

      <StatusBar style="dark" />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SQLiteProvider databaseName="foodframe.db" onInit={initializeDatabase}>
      <AppContent />
    </SQLiteProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f6f1e8',
  },
  authScreen: {
    flex: 1,
    justifyContent: 'center',
    padding: 22,
  },
  brandBlock: {
    marginBottom: 24,
  },
  kicker: {
    color: '#55735f',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0,
    textTransform: 'uppercase',
  },
  title: {
    color: '#20242c',
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: 0,
    marginTop: 6,
  },
  subtitle: {
    color: '#59606c',
    fontSize: 16,
    lineHeight: 23,
    marginTop: 8,
  },
  authPanel: {
    backgroundColor: '#fffdf8',
    borderColor: '#e0d8c8',
    borderRadius: 8,
    borderWidth: 1,
    padding: 16,
  },
  modeRow: {
    backgroundColor: '#e8e0d1',
    borderRadius: 8,
    flexDirection: 'row',
    marginBottom: 16,
    padding: 4,
  },
  modeButton: {
    alignItems: 'center',
    borderRadius: 6,
    flex: 1,
    paddingVertical: 10,
  },
  modeButtonActive: {
    backgroundColor: '#20242c',
  },
  modeText: {
    color: '#59606c',
    fontWeight: '700',
  },
  modeTextActive: {
    color: '#fffdf8',
  },
  input: {
    backgroundColor: '#ffffff',
    borderColor: '#d7dce2',
    borderRadius: 8,
    borderWidth: 1,
    color: '#20242c',
    fontSize: 16,
    marginBottom: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  textArea: {
    minHeight: 86,
    textAlignVertical: 'top',
  },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: '#d95f43',
    borderRadius: 8,
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: 18,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  secondaryButton: {
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderColor: '#b9c2bd',
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: 42,
    paddingHorizontal: 16,
  },
  secondaryButtonText: {
    color: '#31513e',
    fontWeight: '800',
  },
  listContent: {
    padding: 18,
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  editor: {
    backgroundColor: '#fffdf8',
    borderColor: '#e0d8c8',
    borderRadius: 8,
    borderWidth: 1,
    padding: 14,
  },
  imageSlot: {
    alignItems: 'center',
    aspectRatio: 4 / 3,
    backgroundColor: '#e3e8e4',
    borderColor: '#cbd4cf',
    borderRadius: 8,
    borderStyle: 'dashed',
    borderWidth: 1,
    justifyContent: 'center',
    marginBottom: 12,
    overflow: 'hidden',
  },
  imageSlotText: {
    color: '#59606c',
    fontWeight: '700',
  },
  previewImage: {
    height: '100%',
    width: '100%',
  },
  photoActions: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  toolButton: {
    alignItems: 'center',
    backgroundColor: '#31513e',
    borderRadius: 8,
    flex: 1,
    minHeight: 42,
    justifyContent: 'center',
  },
  toolButtonText: {
    color: '#ffffff',
    fontWeight: '800',
  },
  chipRow: {
    gap: 8,
    paddingBottom: 12,
  },
  chip: {
    backgroundColor: '#ffffff',
    borderColor: '#d7dce2',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  chipActive: {
    backgroundColor: '#31513e',
    borderColor: '#31513e',
  },
  chipText: {
    color: '#59606c',
    fontWeight: '700',
  },
  chipTextActive: {
    color: '#ffffff',
  },
  editorActions: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'flex-end',
  },
  sectionTitle: {
    color: '#20242c',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 24,
  },
  filterRow: {
    gap: 8,
    paddingVertical: 12,
  },
  filterChip: {
    backgroundColor: '#ffffff',
    borderColor: '#c9d1cc',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  filterChipActive: {
    backgroundColor: '#20242c',
    borderColor: '#20242c',
  },
  filterChipText: {
    color: '#59606c',
    fontWeight: '800',
  },
  filterChipTextActive: {
    color: '#ffffff',
  },
  emptyState: {
    alignItems: 'center',
    padding: 28,
  },
  emptyTitle: {
    color: '#20242c',
    fontSize: 20,
    fontWeight: '800',
  },
  emptyText: {
    color: '#59606c',
    marginTop: 6,
    textAlign: 'center',
  },
  logCard: {
    backgroundColor: '#fffdf8',
    borderColor: '#e0d8c8',
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 14,
    overflow: 'hidden',
  },
  logImage: {
    aspectRatio: 4 / 3,
    width: '100%',
  },
  logBody: {
    padding: 14,
  },
  cardHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  categoryBadge: {
    backgroundColor: '#e1efe6',
    borderRadius: 6,
    color: '#31513e',
    fontSize: 12,
    fontWeight: '900',
    overflow: 'hidden',
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  dateText: {
    color: '#78808f',
    flexShrink: 1,
    fontSize: 12,
    textAlign: 'right',
  },
  description: {
    color: '#20242c',
    fontSize: 17,
    lineHeight: 24,
    marginTop: 10,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'flex-end',
    marginTop: 14,
  },
  smallButton: {
    backgroundColor: '#eef2f0',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  smallButtonText: {
    color: '#31513e',
    fontWeight: '900',
  },
  dangerButton: {
    backgroundColor: '#fee8e2',
  },
  dangerText: {
    color: '#b13d2b',
  },
});
