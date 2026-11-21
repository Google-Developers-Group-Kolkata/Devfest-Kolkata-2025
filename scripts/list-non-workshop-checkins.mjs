// Lists attendees in attendees-flattened-2026 who are checked in
// (`check_in === true`) but whose ticket is not a workshop ticket.
//
//   node scripts/list-non-workshop-checkins.mjs                 # print a table
//   node scripts/list-non-workshop-checkins.mjs --csv out.csv   # also write a CSV
//
// Read-only: nothing in Firestore is changed, so there is no --dry.
//
// "Workshop" uses the same test as /api/certificate: the ticket name matches
// /workshop/i. Every other tier counts as non-workshop, including the
// "demo(not actual ticket)" tier; its rows are marked "demo" in the output.
//
// The CSV holds attendee PII (email, phone). Keep it out of the repo.
//
// Credentials come from the same FIREBASE_* variables in .env that the site's
// API routes use.

import { readFileSync, writeFileSync } from "node:fs";
import admin from "firebase-admin";

const COLLECTION = "attendees-flattened-2026";
const WORKSHOP_TIER = /workshop/i;
const DEMO_TIER = /demo\s*\(/i;
const USAGE = "usage: node scripts/list-non-workshop-checkins.mjs [--csv <file>]";

const F = (key) => `data_Attendee Details_${key}`;

const COLUMNS = [
    ["Booking Id", (d) => d[F("Booking Id")]],
    ["Name", (d) => d[F("Name")] ?? d[F("Buyer Name")]],
    ["Email", (d) => d[F("Email Address")] ?? d.email],
    ["Phone", (d) => d[F("Phone Number")]],
    ["Ticket", (d) => d[F("Ticket Details_Ticket Name")]],
    ["Organisation", (d) => d[F("Organisation")]],
    ["Note", (d) => (DEMO_TIER.test(String(d[F("Ticket Details_Ticket Name")] ?? "")) ? "demo" : "")],
];

// .env is read directly rather than through a loader: this script runs
// outside Next.js.
const readEnv = () =>
    Object.fromEntries(
        readFileSync(new URL("../.env", import.meta.url), "utf8")
            .split("\n")
            .filter((line) => line.includes("=") && !line.trim().startsWith("#"))
            .map((line) => {
                const at = line.indexOf("=");
                return [
                    line.slice(0, at).trim(),
                    line
                        .slice(at + 1)
                        .trim()
                        .replace(/^["']|["']$/g, ""),
                ];
            })
    );

const parseArgs = (argv) => {
    if (argv.length === 0) return { csv: null };
    if (argv[0] === "--csv" && argv[1] && !argv[1].startsWith("--") && argv.length === 2) {
        return { csv: argv[1] };
    }
    throw new Error(USAGE);
};

const csvCell = (value) => {
    const s = String(value ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const main = async () => {
    const { csv } = parseArgs(process.argv.slice(2));
    const env = { ...readEnv(), ...process.env };

    const credential = {
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey: env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
    };
    if (!credential.projectId || !credential.clientEmail || !credential.privateKey) {
        throw new Error("FIREBASE_PROJECT_ID / CLIENT_EMAIL / PRIVATE_KEY missing");
    }

    admin.initializeApp({ credential: admin.credential.cert(credential) });
    const db = admin.firestore();

    // Firestore cannot filter on "ticket name does not contain workshop", so
    // check_in is filtered server-side and the tier in code.
    const snap = await db.collection(COLLECTION).where("check_in", "==", true).get();
    const rows = snap.docs
        .map((doc) => doc.data())
        .filter((d) => !WORKSHOP_TIER.test(String(d[F("Ticket Details_Ticket Name")] ?? "")))
        .map((d) => COLUMNS.map(([, get]) => String(get(d) ?? "")));

    console.log(
        `${snap.size} checked in, ${rows.length} with a non-workshop ticket ` +
            `(${COLLECTION}, ${credential.projectId}).\n`
    );

    if (rows.length) {
        console.table(
            rows.map((row) => Object.fromEntries(COLUMNS.map(([name], i) => [name, row[i]])))
        );
    }

    if (csv) {
        const lines = [COLUMNS.map(([name]) => name), ...rows].map((row) => row.map(csvCell).join(","));
        writeFileSync(csv, lines.join("\n") + "\n");
        console.log(`\nWrote ${rows.length} rows to ${csv}.`);
    }
};

main().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
