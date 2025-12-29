import { readFileSync } from "fs";
import path from "path";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} from "@firebase/rules-unit-testing";
import { doc, setDoc, updateDoc, serverTimestamp } from "firebase/firestore";

let testEnv;

beforeAll(async () => {
  const rulesPath = path.resolve(process.cwd(), "../firebase/firestore.rules");
  testEnv = await initializeTestEnvironment({
    projectId: "cookies-c6de0",
    firestore: {
      rules: readFileSync(rulesPath, "utf8"),
      host: "127.0.0.1",
      port: 8080
    }
  });
});

afterAll(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

const resetMillisUtc = (nowMillis) => {
  const dayStart = nowMillis - (nowMillis % 86400000);
  const reset = dayStart + (2 * 60 * 60 * 1000);
  return nowMillis >= reset ? reset : reset - 86400000;
};

async function seedUserAndCookie(userId, cookieId, lastRedeemedAt) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "users", userId), {});
    await setDoc(doc(db, "users", userId, "cookies", cookieId), {
      type: "cookie",
      packId: "pack-1",
      assignedAt: new Date("2024-01-01T00:00:00Z"),
      lastRedeemedAt
    });
  });
}

test("password user without admin claim cannot create a pack", async () => {
  const db = testEnv.authenticatedContext("user-1", {
    email: "user@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "password" }
  }).firestore();

  await assertFails(
    setDoc(doc(db, "packs", "pack-1"), {
      status: "available",
      createdAt: new Date(),
      cookies: [],
      type: "cookie"
    })
  );
});

test("admin can create a pack", async () => {
  const db = testEnv.authenticatedContext("admin-1", {
    email: "owwnwrrght@gmail.com",
    email_verified: true,
    admin: true,
    firebase: { sign_in_provider: "password" }
  }).firestore();

  await assertSucceeds(
    setDoc(doc(db, "packs", "pack-1"), {
      status: "available",
      createdAt: new Date(),
      cookies: [],
      type: "cookie"
    })
  );
});

test("admin without verified email cannot create a pack", async () => {
  const db = testEnv.authenticatedContext("admin-2", {
    email: "admin@example.com",
    email_verified: false,
    admin: true,
    firebase: { sign_in_provider: "password" }
  }).firestore();

  await assertFails(
    setDoc(doc(db, "packs", "pack-2"), {
      status: "available",
      createdAt: new Date(),
      cookies: [],
      type: "cookie"
    })
  );
});

test("non-admin cannot write cookie registry", async () => {
  const db = testEnv.authenticatedContext("user-1", {
    email: "user@example.com",
    firebase: { sign_in_provider: "phone" }
  }).firestore();

  await assertFails(
    setDoc(doc(db, "cookieRegistry", "cookie-1"), {
      packId: "pack-1",
      type: "cookie",
      createdAt: new Date()
    })
  );
});

test("cookie redemption allowed after reset window", async () => {
  const nowMillis = Date.now();
  const resetMillis = resetMillisUtc(nowMillis);
  const oldTimestamp = new Date(resetMillis - 1000);
  await seedUserAndCookie("user-1", "cookie-1", oldTimestamp);

  const db = testEnv.authenticatedContext("user-1", {
    email: "user@example.com",
    firebase: { sign_in_provider: "phone" }
  }).firestore();

  await assertSucceeds(
    updateDoc(doc(db, "users", "user-1", "cookies", "cookie-1"), {
      lastRedeemedAt: serverTimestamp(),
      lastRedeemedBy: "user-1"
    })
  );
});

test("cookie redemption blocked within same reset window", async () => {
  const nowMillis = Date.now();
  const resetMillis = resetMillisUtc(nowMillis);
  const recent = new Date(resetMillis + 1000);

  await seedUserAndCookie("user-1", "cookie-2", recent);

  const db = testEnv.authenticatedContext("user-1", {
    email: "user@example.com",
    firebase: { sign_in_provider: "phone" }
  }).firestore();

  await assertFails(
    updateDoc(doc(db, "users", "user-1", "cookies", "cookie-2"), {
      lastRedeemedAt: serverTimestamp(),
      lastRedeemedBy: "user-1"
    })
  );
});

test("timezone offset update rejects invalid values", async () => {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", "user-3"), {
      timezoneOffsetMinutes: 0,
      timezoneUpdatedAt: new Date()
    });
  });

  const db = testEnv.authenticatedContext("user-3", {
    email: "user3@example.com",
    firebase: { sign_in_provider: "phone" }
  }).firestore();

  await assertFails(
    updateDoc(doc(db, "users", "user-3"), {
      timezoneOffsetMinutes: 2000,
      timezoneUpdatedAt: serverTimestamp()
    })
  );
});

test("timezone offset update throttles rapid changes", async () => {
  const now = new Date();
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "users", "user-4"), {
      timezoneOffsetMinutes: 0,
      timezoneUpdatedAt: now
    });
  });

  const db = testEnv.authenticatedContext("user-4", {
    email: "user4@example.com",
    firebase: { sign_in_provider: "phone" }
  }).firestore();

  await assertFails(
    updateDoc(doc(db, "users", "user-4"), {
      timezoneOffsetMinutes: 60,
      timezoneUpdatedAt: serverTimestamp()
    })
  );
});

test("unauthenticated users cannot create leads", async () => {
  const db = testEnv.unauthenticatedContext().firestore();

  await assertFails(
    setDoc(doc(db, "leads", "lead-1"), {
      email: "test@example.com",
      address: "123 Main St",
      createdAt: new Date(),
      source: "web_request_cookies"
    })
  );
});
