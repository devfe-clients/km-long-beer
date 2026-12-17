import { initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, signOut, type Auth } from "firebase/auth";
import { getFirestore, initializeFirestore, memoryLocalCache, type Firestore } from "firebase/firestore";

const config = {
  apiKey: import.meta.env["VITE_FIREBASE_API_KEY"] as string | undefined,
  authDomain: import.meta.env["VITE_FIREBASE_AUTH_DOMAIN"] as string | undefined,
  projectId: import.meta.env["VITE_FIREBASE_PROJECT_ID"] as string | undefined,
  storageBucket: import.meta.env["VITE_FIREBASE_STORAGE_BUCKET"] as string | undefined,
  messagingSenderId: import.meta.env["VITE_FIREBASE_MESSAGING_SENDER_ID"] as string | undefined,
  appId: import.meta.env["VITE_FIREBASE_APP_ID"] as string | undefined,
};

export const firebaseConfigurado = Object.values(config).every((valor) => Boolean(valor?.trim()));
let app: FirebaseApp | undefined;
let auth: Auth | undefined;
let firestore: Firestore | undefined;

export function firebaseApp() {
  if (!firebaseConfigurado) throw new Error("Configure o Firebase próprio da Km Long Beer.");
  if (!app) app = initializeApp({apiKey: config.apiKey!, authDomain: config.authDomain!, projectId: config.projectId!, storageBucket: config.storageBucket!, messagingSenderId: config.messagingSenderId!, appId: config.appId!});
  return app;
}

export function firebaseAuth() {
  if (!auth) auth = getAuth(firebaseApp());
  return auth;
}

export function firebaseDb() {
  if (!firestore) {
    try {
      firestore = initializeFirestore(firebaseApp(), { localCache: memoryLocalCache() });
    } catch {
      firestore = getFirestore(firebaseApp());
    }
  }
  return firestore;
}

export async function entrarFirebase(email: string, senha: string) {
  return signInWithEmailAndPassword(firebaseAuth(), email, senha);
}

export async function sairFirebase() {
  return signOut(firebaseAuth());
}
