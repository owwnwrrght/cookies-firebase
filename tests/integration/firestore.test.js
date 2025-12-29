import { initializeApp, deleteApp } from "firebase/app";
import {
  getAuth,
  connectAuthEmulator,
  signInAnonymously
} from "firebase/auth";
import {
  getFirestore,
  connectFirestoreEmulator,
  doc,
  setDoc,
  getDoc
} from "firebase/firestore";

let app;
let auth;
let db;

beforeAll(() => {
  app = initializeApp({
    projectId: "cookies-c6de0",
    apiKey: "demo"
  });
  auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
});

afterAll(async () => {
  if (app) {
    await deleteApp(app);
  }
});

test("signed-in user can write their own profile", async () => {
  const result = await signInAnonymously(auth);
  const uid = result.user.uid;

  await setDoc(doc(db, "users", uid), {
    onboardingComplete: false
  });

  const snapshot = await getDoc(doc(db, "users", uid));
  expect(snapshot.exists()).toBe(true);
  expect(snapshot.data().onboardingComplete).toBe(false);
});
