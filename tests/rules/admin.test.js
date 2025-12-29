import { readFileSync } from "fs";
import path from "path";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} from "@firebase/rules-unit-testing";
import {
  doc,
  setDoc,
  getDoc
} from "firebase/firestore";

let testEnv;

beforeAll(async () => {
  const projectId = "cookies-c6de0";
  // Assuming test is run from 'tests/' directory
  const rules = readFileSync(
    path.join(process.cwd(), "../firebase/firestore.rules"),
    "utf8"
  );

  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: {
      rules,
      host: "127.0.0.1",
      port: 8080
    }
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

describe("Firestore rules (admins for privileged writes)", () => {
  test("unauthenticated users cannot read or write packs", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "packs/anyPack")));
    await assertFails(
      setDoc(doc(db, "packs/unauthPack"), { status: "available" })
    );
  });

  test("signed-in users can read packs", async () => {
    const ctx = testEnv.authenticatedContext("user1", { email: "user1@test.com" });
    const db = ctx.firestore();

    await assertSucceeds(getDoc(doc(db, "packs/pack1")));
  });

  test("non-admin users cannot create packs", async () => {
    const ctx = testEnv.authenticatedContext("user1", {
      email: "user1@test.com",
      email_verified: true
    });
    const db = ctx.firestore();

    await assertFails(
      setDoc(doc(db, "packs/pack1"), {
        status: "available",
        type: "cookie",
        cookies: [{ id: "c1", type: "cookie" }],
        createdAt: new Date(),
        claimedBy: null,
        claimedAt: null
      })
    );
  });

  test("admin users can create packs", async () => {
    const ctx = testEnv.authenticatedContext("adminUser", {
      email: "admin@test.com",
      email_verified: true,
      admin: true
    });
    const db = ctx.firestore();

    await assertSucceeds(
      setDoc(doc(db, "packs/pack1"), {
        status: "available",
        type: "cookie",
        cookies: [{ id: "c1", type: "cookie" }],
        createdAt: new Date(),
        claimedBy: null,
        claimedAt: null
      })
    );
  });

  test("admin users can write cookie registry", async () => {
    const ctx = testEnv.authenticatedContext("adminUser", {
      email: "user2@test.com",
      email_verified: true,
      admin: true
    });
    const db = ctx.firestore();

    await assertSucceeds(
      setDoc(doc(db, "cookieRegistry/c1"), {
        packId: "pack1",
        type: "cookie"
      })
    );
  });

  test("admin users can write audit logs", async () => {
    const ctx = testEnv.authenticatedContext("loggerUser", {
      email: "logger@test.com",
      email_verified: true,
      admin: true
    });
    const db = ctx.firestore();

    await assertSucceeds(
      setDoc(doc(db, "auditLogs/log1"), {
        action: "create_pack",
        performedAt: new Date()
      })
    );
  });

  test("users can only access their own profile data", async () => {
    const userCtx = testEnv.authenticatedContext("user123", { email: "user123@test.com" });
    const otherCtx = testEnv.authenticatedContext("user456", { email: "user456@test.com" });

    const userDb = userCtx.firestore();
    const otherDb = otherCtx.firestore();

    await assertSucceeds(
      setDoc(doc(userDb, "users/user123"), {
        cookieValues: { cookie: 30 }
      })
    );

    await assertSucceeds(getDoc(doc(userDb, "users/user123")));
    await assertFails(getDoc(doc(otherDb, "users/user123")));
  });
});
