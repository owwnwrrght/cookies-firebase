const crypto = require("crypto");
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2");
const admin = require("firebase-admin");

admin.initializeApp();
setGlobalOptions({ region: "us-central1" });

const RATE_LIMIT_WINDOW_MS = 60 * 1000;

function normalizeEmail(value) {
  return value.trim().toLowerCase();
}

function isValidEmail(value) {
  return typeof value === "string" &&
    value.includes("@") &&
    value.length <= 320;
}

function isValidAddress(value) {
  return typeof value === "string" &&
    value.trim().length > 0 &&
    value.length <= 1000;
}

function hashIp(ip) {
  return crypto.createHash("sha256").update(ip).digest("hex");
}

exports.createLead = onCall(
  { enforceAppCheck: true },
  async (request) => {
    if (!request.app) {
      throw new HttpsError("failed-precondition", "App Check required.");
    }

    const email = normalizeEmail(request.data?.email ?? "");
    const address = request.data?.address ?? "";
    if (!isValidEmail(email)) {
      throw new HttpsError("invalid-argument", "Invalid email.");
    }
    if (!isValidAddress(address)) {
      throw new HttpsError("invalid-argument", "Invalid address.");
    }

    const rawIp = request.rawRequest?.headers["x-forwarded-for"] ??
      request.rawRequest?.ip ??
      "unknown";
    const ip = Array.isArray(rawIp) ? rawIp[0] : String(rawIp).split(",")[0].trim();
    const ipHash = hashIp(ip);

    const db = admin.firestore();
    const rateRef = db.collection("leadRateLimits").doc(ipHash);
    const now = admin.firestore.Timestamp.now();

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(rateRef);
      if (snap.exists) {
        const lastSubmittedAt = snap.get("lastSubmittedAt");
        if (lastSubmittedAt instanceof admin.firestore.Timestamp) {
          const elapsed = now.toMillis() - lastSubmittedAt.toMillis();
          if (elapsed < RATE_LIMIT_WINDOW_MS) {
            throw new HttpsError("resource-exhausted", "Too many requests.");
          }
        }
      }
      tx.set(rateRef, { lastSubmittedAt: now }, { merge: true });
    });

    await db.collection("leads").add({
      email,
      address,
      createdAt: now,
      source: "web_request_cookies"
    });

    return { success: true };
  }
);
