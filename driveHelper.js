'use strict';

const { google } = require('googleapis');

const SERVICE_ACCOUNT_EMAIL = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
const ROOT_FOLDER_ID = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID;

// CRITICAL: Replace escaped \\n sequences with real newlines.
// Dotenv stores PEM keys with literal \\n. googleapis JWT requires actual newlines.
const PRIVATE_KEY = (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n');

const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive'];

/**
 * Creates and returns an authenticated Google Drive v3 client.
 * Uses JWT (Service Account) auth. Token refresh is handled by googleapis.
 *
 * @returns {import('googleapis').drive_v3.Drive}
 */
function getDriveClient() {
  const auth = new google.auth.JWT(
    SERVICE_ACCOUNT_EMAIL,
    null,
    PRIVATE_KEY,
    DRIVE_SCOPES
  );

  return google.drive({ version: 'v3', auth });
}

/**
 * Builds the standardized folder name.
 * Format: "FirstName LastName - email@example.com"
 *
 * @param {string} firstName
 * @param {string} lastName
 * @param {string} email
 * @returns {string}
 */
function buildFolderName(firstName, lastName, email) {
  return `${firstName} ${lastName} - ${email}`;
}

/**
 * Checks if a folder with the given name already exists inside ROOT_FOLDER_ID.
 *
 * @param {import('googleapis').drive_v3.Drive} drive
 * @param {string} folderName
 * @returns {Promise<boolean>} true if folder exists
 */
async function folderExists(drive, folderName) {
  // Escape single quotes to avoid breaking the Drive API query string.
  const escapedName = folderName.replace(/'/g, "\\'");

  const query = [
    `name = '${escapedName}'`,
    `'${ROOT_FOLDER_ID}' in parents`,
    `mimeType = 'application/vnd.google-apps.folder'`,
    `trashed = false`,
  ].join(' and ');

  const response = await drive.files.list({
    q: query,
    fields: 'files(id, name)',
    spaces: 'drive',
    pageSize: 1,
  });

  const files = response.data.files || [];
  return files.length > 0;
}

/**
 * Creates a new folder inside ROOT_FOLDER_ID.
 *
 * @param {import('googleapis').drive_v3.Drive} drive
 * @param {string} folderName
 * @returns {Promise<string>} The new folder's Google Drive file ID
 */
async function createFolder(drive, folderName) {
  const response = await drive.files.create({
    requestBody: {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [ROOT_FOLDER_ID],
    },
    fields: 'id, name',
  });

  return response.data.id;
}

/**
 * Main entry point: ensures a Drive folder exists for the given customer.
 * Creates the folder if it does not already exist; skips if it does.
 *
 * @param {string} firstName
 * @param {string} lastName
 * @param {string} email
 */
async function ensureDriveFolder(firstName, lastName, email) {
  const folderName = buildFolderName(firstName, lastName, email);
  const drive = getDriveClient();

  const exists = await folderExists(drive, folderName);

  if (exists) {
    console.log(`[driveHelper] Folder already exists, skipping: "${folderName}"`);
    return;
  }

  const newFolderId = await createFolder(drive, folderName);
  console.log(`[driveHelper] Created folder "${folderName}" with id: ${newFolderId}`);
}

module.exports = {
  ensureDriveFolder,
};
