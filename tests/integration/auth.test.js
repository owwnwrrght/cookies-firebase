import { initializeApp, deleteApp } from "firebase/app";
import {
  getAuth,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut
} from "firebase/auth";

let app;
let auth;

beforeAll(() => {
  app = initializeApp({
    projectId: "cookies-c6de0",
    apiKey: "demo"
  });
  auth = getAuth(app);
  // Jest runs in JSDOM or Node. "http://127.0.0.1:9099" is fine.
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
});

afterAll(async () => {
  if (app) {
    await deleteApp(app);
  }
});

test("auth emulator can create and sign in a user", async () => {
  const email = `user_${Date.now()}@example.com`;
  const password = "password123";

  const created = await createUserWithEmailAndPassword(auth, email, password);
  expect(created.user.uid).toBeTruthy();

  await signOut(auth);

  const signedIn = await signInWithEmailAndPassword(auth, email, password);
  expect(signedIn.user.uid).toBeTruthy();
});
