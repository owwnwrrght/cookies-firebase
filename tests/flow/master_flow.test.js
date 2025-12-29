import { readFileSync } from "fs";
import path from "path";
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} from "@firebase/rules-unit-testing";
import { doc, setDoc, getDoc, updateDoc, serverTimestamp } from "firebase/firestore";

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

describe("Master Logic Flow: Admin Create -> User Claim -> User Redeem", () => {
  test("Complete lifecycle", async () => {
    // 1. Setup: Create contexts for Admin and User
    // Note: redemption window enforcement now uses server time (UTC reset at 2 AM).
    
    // Create Admin context
    const adminCtx = testEnv.authenticatedContext("admin_master", {
      email: "admin@master.com",
      email_verified: true,
      admin: true
    });
    const adminDb = adminCtx.firestore();

    // Create User context
    const userId = "user_master";
    const userCtx = testEnv.authenticatedContext(userId, {
      email: "user@master.com",
      email_verified: true
    });
    const userDb = userCtx.firestore();


    // ---------------------------------------------------------
    // STEP 1: Admin Creates a Pack
    // ---------------------------------------------------------
    const packId = "master_pack_1";
    const cookieId = "master_cookie_1";
    const packData = {
      status: "available",
      type: "cookie",
      createdAt: new Date(),
      cookies: [{ id: cookieId, type: "cookie" }],
      claimedBy: null,
      claimedAt: null
    };

    await assertSucceeds(
      setDoc(doc(adminDb, "packs", packId), packData)
    );
    await assertSucceeds(
      setDoc(doc(adminDb, "cookieRegistry", cookieId), {
        packId,
        type: "cookie",
        createdAt: serverTimestamp()
      })
    );
    // Verify user can see it
    await assertSucceeds(getDoc(doc(userDb, "packs", packId)));


    // ---------------------------------------------------------
    // STEP 2: User Claims the Pack
    // ---------------------------------------------------------
    // User updates the pack status to 'claimed' and sets themselves as owner.
    // Rules require: status=claimed, claimedBy=auth.uid, claimedAt=timestamp
    await assertSucceeds(
      updateDoc(doc(userDb, "packs", packId), {
        status: "claimed",
        claimedBy: userId,
        claimedAt: serverTimestamp(),
        claimCookieId: cookieId
      })
    );


    // ---------------------------------------------------------
    // STEP 3: User 'Downloads' Cookies (Simulated Client Logic)
    // ---------------------------------------------------------
    // The client app would read the pack's cookies and write them to the user's subcollection.
    
    // First, ensure user profile exists (for timezone offset)
    await assertSucceeds(
      setDoc(doc(userDb, "users", userId), {
        onboardingComplete: false,
        cookieValues: { cookie: 30 }
      })
    );

    // Now write the cookie to user's profile
    const userCookiePath = `users/${userId}/cookies/${cookieId}`;
    const userCookieData = {
      type: "cookie",
      packId: packId,
      assignedAt: serverTimestamp()
    };

    await assertSucceeds(
      setDoc(doc(userDb, userCookiePath), userCookieData)
    );


    // ---------------------------------------------------------
    // STEP 4: First Redemption (Should Succeed)
    // ---------------------------------------------------------
    // We are at Local Noon. Reset was 2 AM. LastRedeemed is NULL.
    // Null logic: allowed?
    // Rule: !(resource.data.lastRedeemedAt is timestamp) OR ...
    // Yes, if it's null (or missing), the first condition `!(... is timestamp)` is TRUE. So ALLOWED.
    
    // Note: We need to preserve other fields exactly as they are (based on rule `request.resource.data.type == resource.data.type` etc.)
    
    // Get the current cookie state to ensure we send correct data back
    const cookieSnap = await getDoc(doc(userDb, userCookiePath));
    const currentData = cookieSnap.data();

    const redeemUpdate1 = {
      ...currentData,
      lastRedeemedAt: serverTimestamp(),
      lastRedeemedBy: userId
    };

    await assertSucceeds(
      updateDoc(doc(userDb, userCookiePath), redeemUpdate1)
    );


    // ---------------------------------------------------------
    // STEP 5: Second Redemption Immediately (Should Fail)
    // ---------------------------------------------------------
    // We just redeemed at Noon. Reset is 2 AM (Today).
    // LastRedeemed (Noon) < Reset (2 AM) ??? 
    // Noon > 2 AM.
    // So `LastRedeemed < Reset` is FALSE.
    // So `canRedeemCookie` should return FALSE.
    // So update should FAIL.
    
    const redeemUpdate2 = {
      ...currentData,
      lastRedeemedAt: serverTimestamp(),
      lastRedeemedBy: userId
    };

    await assertFails(
      updateDoc(doc(userDb, userCookiePath), redeemUpdate2)
    );

  });
});
