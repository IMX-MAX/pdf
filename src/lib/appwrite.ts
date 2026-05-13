import { Client, Account, Databases, Storage } from "appwrite";

export const APPWRITE_PROJECT_ID = "69928cbb002d9fe2510a";
export const APPWRITE_ENDPOINT = "https://tor.cloud.appwrite.io/v1";
export const APPWRITE_DB_ID = "nafen-db";
export const APPWRITE_COLLECTION_PDFS = "pdfs";
export const APPWRITE_BUCKET_PDFS = "pdf-files";

const client = new Client()
    .setEndpoint(APPWRITE_ENDPOINT)
    .setProject(APPWRITE_PROJECT_ID);

const account = new Account(client);
const databases = new Databases(client);
const storage = new Storage(client);

// Ping to verify setup on app start
client.ping().then(() => console.log('Appwrite Ping Success!')).catch(console.error);

export { client, account, databases, storage };
