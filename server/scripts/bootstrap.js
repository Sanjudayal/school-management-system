import { StringDecoder } from "node:string_decoder";
import { createInterface } from "node:readline/promises";
import process from "node:process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../src/config/database.js";
import { env } from "../src/config/env.js";
import { AcademicYear } from "../src/modules/academics/academicYear.model.js";
import { School } from "../src/modules/schools/school.model.js";
import { User } from "../src/modules/users/user.model.js";
import { hashPassword } from "../src/utils/password.js";

const BOOTSTRAP_COLLECTION = "bootstrapstates";
const BOOTSTRAP_STATE_ID = "initial-school";
const SAFE_DIAGNOSTIC_TOKEN = /^[A-Za-z0-9_.-]{1,80}$/;
const SENSITIVE_MESSAGE_KEY = new RegExp(
  `(["']?(?:passwordHash|password|passwd|secret|token|username|credential|email|phone|address|guardianName|guardianPhone|activeAcademicYearId|schoolId|timezone|name|_id)["']?\\s*[:=]\\s*)(?:"(?:\\\\.|[^"])*"|'(?:\\\\.|[^'])*'|[^\\s,}\\]]+)`,
  "gi",
);

class BootstrapOperationError extends Error {
  constructor(operation, cause, category) {
    super("Bootstrap operation failed");
    this.name = "BootstrapOperationError";
    this.operation = operation;
    this.cause = cause;
    this.category = category;
  }
}

async function runOperation(operation, action) {
  try {
    return await action();
  } catch (error) {
    if (error instanceof BootstrapOperationError) {
      throw error;
    }

    throw new BootstrapOperationError(operation, error);
  }
}

function getRootCause(error) {
  return error instanceof BootstrapOperationError
    ? error.cause
    : error?.cause || error;
}

function getDiagnosticCategory(error, operation, explicitCategory) {
  if (explicitCategory) {
    return explicitCategory;
  }
  if (
    operation === "password hashing" &&
    (error?.name === "RangeError" || error?.name === "TypeError")
  ) {
    return "password_policy";
  }
  if (error?.name === "ValidationError" || error?.name === "CastError") {
    return "validation";
  }
  if (error?.code === 11000) {
    return operation === "bootstrap initialization marker insert"
      ? "duplicate_initialization"
      : "duplicate_key";
  }
  if (error?.code === 13 || error?.codeName === "Unauthorized") {
    return "database_permission";
  }
  if (error?.code === 18 || error?.codeName === "AuthenticationFailed") {
    return "database_authentication";
  }
  if (error?.code === 8000 && error?.codeName === "AtlasError") {
    return "atlas_error";
  }
  if (
    error?.codeName === "IllegalOperation" ||
    error?.codeName === "OperationNotSupportedInTransaction" ||
    error?.codeName === "NoSuchTransaction" ||
    error?.code === 20 ||
    error?.code === 251 ||
    error?.errorLabels?.includes("TransientTransactionError") ||
    error?.errorLabels?.includes("UnknownTransactionCommitResult")
  ) {
    return "transaction_compatibility";
  }
  if (/Network|ServerSelection|NotConnected/.test(error?.name || "")) {
    return "database_connectivity";
  }
  if (error?.code === 48 || error?.codeName === "NamespaceExists") {
    return "collection_setup_race";
  }

  return "database_operation";
}

function safeToken(value) {
  return typeof value === "string" && SAFE_DIAGNOSTIC_TOKEN.test(value)
    ? value
    : undefined;
}

function getDiagnosticFields(error) {
  let candidates = [];
  if (error?.name === "ValidationError" && error.errors) {
    candidates = Object.keys(error.errors);
  } else if (error?.name === "CastError" && error.path) {
    candidates = [error.path];
  } else if (error?.keyPattern) {
    candidates = Object.keys(error.keyPattern);
  }

  return [...new Set(candidates.map(safeToken).filter(Boolean))].sort();
}

function sanitizeMongoServerMessage(message) {
  return String(message || "")
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, "[REDACTED_MONGODB_URI]")
    .replace(
      /\b(?:keyValue|key value|dup key)\s*[:=]\s*\{[^}]*\}/gi,
      "[REDACTED_KEY_VALUES]",
    )
    .replace(/\bdocuments?\s*[:=]\s*\[[^\]]*\]/gi, "documents:[REDACTED]")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[REDACTED_EMAIL]")
    .replace(SENSITIVE_MESSAGE_KEY, "$1[REDACTED]")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .slice(0, 500);
}

export function formatBootstrapDiagnostic(
  error,
  fallbackOperation = "bootstrap startup",
) {
  const operation =
    error instanceof BootstrapOperationError
      ? error.operation
      : fallbackOperation;
  const cause = getRootCause(error);
  const category = getDiagnosticCategory(cause, operation, error?.category);
  const details = [`category=${category}`];
  const type = safeToken(cause?.name);
  const code =
    typeof cause?.code === "number"
      ? String(cause.code)
      : safeToken(cause?.code);
  const codeName = safeToken(cause?.codeName);
  const fields = getDiagnosticFields(cause);

  if (type) {
    details.push(`type=${type}`);
  }
  if (code) {
    details.push(`code=${code}`);
  }
  if (codeName) {
    details.push(`codeName=${codeName}`);
  }
  if (fields.length > 0) {
    details.push(`fields=${fields.join(",")}`);
  }
  if (
    operation === "School model/index initialization" &&
    cause?.name === "MongoServerError"
  ) {
    const message = sanitizeMongoServerMessage(cause.message);
    if (message) {
      details.push(`message=${message}`);
    }
  }

  if (error?.cleanupFailure) {
    const cleanupFailure = error.cleanupFailure;
    const cleanupCause = getRootCause(cleanupFailure);
    const cleanupCategory = getDiagnosticCategory(
      cleanupCause,
      cleanupFailure.operation,
      cleanupFailure.category,
    );
    const cleanupCode =
      typeof cleanupCause?.code === "number"
        ? String(cleanupCause.code)
        : safeToken(cleanupCause?.code);
    details.push(`cleanupCategory=${cleanupCategory}`);
    if (cleanupCode) {
      details.push(`cleanupCode=${cleanupCode}`);
    }
  }

  return `Bootstrap failed during ${operation} [${details.join("; ")}].`;
}

export function getDatabaseName(mongoUri) {
  let parsedUri;
  try {
    parsedUri = new URL(mongoUri);
  } catch {
    throw new Error("MONGODB_URI must be a valid MongoDB connection string");
  }

  const databaseName = decodeURIComponent(
    parsedUri.pathname.replace(/^\/+/, ""),
  );
  if (!databaseName) {
    throw new Error("MONGODB_URI must specify a target database name");
  }

  return databaseName;
}

export function assertBootstrapTarget({ nodeEnv, databaseName, confirmation }) {
  if (nodeEnv !== "development") {
    throw new Error("Bootstrap is restricted to NODE_ENV=development");
  }

  if (confirmation !== databaseName) {
    throw new Error("Database confirmation did not match; bootstrap cancelled");
  }
}

async function ensureBootstrapCollection(database) {
  const exists = await runOperation(
    "bootstrap guard collection lookup",
    async () => {
      const cursor = database.listCollections(
        { name: BOOTSTRAP_COLLECTION },
        { nameOnly: true },
      );
      return cursor.hasNext();
    },
  );
  if (exists) {
    return;
  }

  await runOperation("bootstrap guard collection creation", async () => {
    try {
      await database.createCollection(BOOTSTRAP_COLLECTION);
    } catch (error) {
      if (error.code !== 48) {
        throw error;
      }
    }
  });
}

export async function createInitialRecords({
  connection,
  models = { School, AcademicYear, User },
  school,
  academicYear,
  administrator,
  hash = hashPassword,
}) {
  const database = connection.db;
  const passwordHash = await runOperation("password hashing", () =>
    hash(administrator.password),
  );
  await runOperation("School model/index initialization", () =>
    models.School.init(),
  );
  await runOperation("AcademicYear model/index initialization", () =>
    models.AcademicYear.init(),
  );
  await runOperation("User model/index initialization", () =>
    models.User.init(),
  );
  await ensureBootstrapCollection(database);

  const stateCollection = await runOperation(
    "bootstrap guard collection access",
    () => database.collection(BOOTSTRAP_COLLECTION),
  );
  const session = await runOperation("transaction session start", () =>
    connection.startSession(),
  );

  let transactionFailure;
  try {
    await runOperation("MongoDB transaction", () =>
      session.withTransaction(
        async () => {
          await runOperation("bootstrap initialization marker insert", () =>
            stateCollection.insertOne(
              { _id: BOOTSTRAP_STATE_ID, createdAt: new Date() },
              { session },
            ),
          );

          for (const [modelName, model] of [
            ["School", models.School],
            ["AcademicYear", models.AcademicYear],
            ["User", models.User],
          ]) {
            const existing = await runOperation(
              `${modelName} initialization guard`,
              () => model.exists({}).session(session),
            );
            if (existing) {
              throw new BootstrapOperationError(
                "existing-record guard",
                undefined,
                "duplicate_initialization",
              );
            }
          }

          const [createdSchool] = await runOperation(
            "School document creation",
            () =>
              models.School.create(
                [{ ...school, activeAcademicYearId: null }],
                { session },
              ),
          );
          const [createdAcademicYear] = await runOperation(
            "AcademicYear document creation",
            () =>
              models.AcademicYear.create(
                [
                  {
                    ...academicYear,
                    schoolId: createdSchool._id,
                    isActive: true,
                  },
                ],
                { session },
              ),
          );

          await runOperation("School active-year pointer update", async () => {
            const result = await models.School.updateOne(
              { _id: createdSchool._id, activeAcademicYearId: null },
              { $set: { activeAcademicYearId: createdAcademicYear._id } },
              { session, runValidators: true },
            );

            if (result.matchedCount !== 1) {
              throw new BootstrapOperationError(
                "School active-year pointer invariant",
                undefined,
                "data_integrity",
              );
            }
          });

          await runOperation("Admin User document creation", () =>
            models.User.create(
              [
                {
                  schoolId: createdSchool._id,
                  name: administrator.name,
                  email: administrator.email,
                  passwordHash,
                  role: "admin",
                  isActive: true,
                  mustChangePassword: false,
                },
              ],
              { session },
            ),
          );
        },
        {
          readPreference: "primary",
          readConcern: { level: "snapshot" },
          writeConcern: { w: "majority" },
        },
      ),
    );
  } catch (error) {
    transactionFailure = error;
  }

  try {
    await session.endSession();
  } catch (error) {
    const cleanupFailure = new BootstrapOperationError(
      "transaction session cleanup",
      error,
    );
    if (transactionFailure) {
      transactionFailure.cleanupFailure = cleanupFailure;
    } else {
      transactionFailure = cleanupFailure;
    }
  }

  if (transactionFailure) {
    throw transactionFailure;
  }
}

function askLine(question) {
  const interfaceInstance = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return interfaceInstance
    .question(question)
    .finally(() => interfaceInstance.close());
}

function askSecret(question) {
  const input = process.stdin;
  const output = process.stdout;

  if (!input.isTTY || !output.isTTY || typeof input.setRawMode !== "function") {
    throw new Error(
      "Run bootstrap from an interactive terminal to enter credentials securely",
    );
  }

  output.write(question);

  return new Promise((resolveSecret, rejectSecret) => {
    const decoder = new StringDecoder("utf8");
    let value = "";
    const wasRaw = input.isRaw;
    const wasPaused = input.isPaused();

    const cleanup = () => {
      input.off("data", onData);
      input.off("error", onError);
      input.setRawMode(wasRaw);
      if (wasPaused) {
        input.pause();
      }
      output.write("\n");
    };

    const onError = (error) => {
      cleanup();
      rejectSecret(error);
    };

    const onData = (chunk) => {
      for (const character of decoder.write(chunk)) {
        if (character === "\u0003" || character === "\u0004") {
          cleanup();
          rejectSecret(new Error("Credential entry cancelled"));
          return;
        }

        if (character === "\r" || character === "\n") {
          cleanup();
          resolveSecret(value);
          return;
        }

        if (character === "\u007f" || character === "\b") {
          value = Array.from(value).slice(0, -1).join("");
        } else {
          value += character;
        }
      }
    };

    input.setRawMode(true);
    input.on("data", onData);
    input.once("error", onError);
    input.resume();
  });
}

function parseDate(value, label) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${label} must use YYYY-MM-DD format`);
  }

  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error(`${label} must be a valid calendar date`);
  }

  return date;
}

async function runBootstrap() {
  if (process.argv.length > 2) {
    throw new Error("Bootstrap does not accept command-line arguments");
  }

  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Run bootstrap manually from an interactive terminal");
  }

  if (env.NODE_ENV !== "development") {
    throw new Error("Bootstrap is restricted to NODE_ENV=development");
  }

  if (!env.MONGODB_URI) {
    throw new Error("MONGODB_URI is required to run bootstrap");
  }

  const databaseName = getDatabaseName(env.MONGODB_URI);
  console.log(`Target database: ${databaseName}`);
  const confirmation = await askLine(`Type "${databaseName}" to confirm: `);
  assertBootstrapTarget({ nodeEnv: env.NODE_ENV, databaseName, confirmation });

  const schoolName = (await askLine("School name: ")).trim();
  const schoolEmail = (await askLine("School email (optional): ")).trim();
  const schoolAddress = (await askLine("School address (optional): ")).trim();
  const schoolPhone = (await askLine("School phone (optional): ")).trim();
  const timezoneInput = (await askLine("Timezone [Asia/Kolkata]: ")).trim();
  const academicYearName = (
    await askLine("Initial academic year name: ")
  ).trim();
  const startDate = parseDate(
    (await askLine("Academic year start date (YYYY-MM-DD): ")).trim(),
    "Start date",
  );
  const endDate = parseDate(
    (await askLine("Academic year end date (YYYY-MM-DD): ")).trim(),
    "End date",
  );
  if (endDate <= startDate) {
    throw new Error("End date must be later than start date");
  }

  const administratorName = (await askLine("Administrator name: ")).trim();
  const administratorEmail = (await askLine("Administrator email: ")).trim();
  const password = await askSecret("Administrator password (input hidden): ");
  const passwordConfirmation = await askSecret(
    "Confirm administrator password (input hidden): ",
  );
  if (password !== passwordConfirmation) {
    throw new Error("Administrator passwords do not match");
  }

  if (
    !schoolName ||
    !academicYearName ||
    !administratorName ||
    !administratorEmail
  ) {
    throw new Error(
      "School, academic year, and administrator names/emails are required",
    );
  }

  await connectDatabase(env.MONGODB_URI);
  await createInitialRecords({
    connection: mongoose.connection,
    school: {
      name: schoolName,
      email: schoolEmail || undefined,
      address: schoolAddress || undefined,
      phone: schoolPhone || undefined,
      timezone: timezoneInput || "Asia/Kolkata",
    },
    academicYear: { name: academicYearName, startDate, endDate },
    administrator: {
      name: administratorName,
      email: administratorEmail,
      password,
    },
  });

  console.log(
    "Bootstrap completed: school, academic year, and administrator created.",
  );
}

async function main() {
  try {
    await runBootstrap();
  } catch (error) {
    if (error?.name === "BootstrapOperationError") {
      console.error(formatBootstrapDiagnostic(error));
    } else if (error?.message?.startsWith("Database connection failed:")) {
      console.error(formatBootstrapDiagnostic(error, "database connection"));
    } else if (
      error?.message?.startsWith("Bootstrap is restricted") ||
      error?.message?.startsWith("Bootstrap does not accept") ||
      error?.message?.startsWith("Database confirmation") ||
      error?.message?.startsWith("MONGODB_URI") ||
      error?.message?.startsWith("Run bootstrap") ||
      error?.message?.startsWith("Administrator") ||
      error?.message?.startsWith("Password") ||
      error?.message?.startsWith("School,") ||
      error?.message?.startsWith("Start date") ||
      error?.message?.startsWith("End date") ||
      error?.message === "Credential entry cancelled"
    ) {
      console.error(error.message);
    } else {
      console.error(formatBootstrapDiagnostic(error));
    }
    process.exitCode = 1;
  } finally {
    try {
      await disconnectDatabase();
    } catch (error) {
      console.error(formatBootstrapDiagnostic(error, "database disconnect"));
      process.exitCode = 1;
    }
  }
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await main();
}
