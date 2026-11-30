import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyDvkATrNBMhmBJnaJjb-21rT8-5bQ3K_ck',
  authDomain: 'class-robot-5a8f0.firebaseapp.com',
  projectId: 'class-robot-5a8f0',
  storageBucket: 'class-robot-5a8f0.firebasestorage.app',
  messagingSenderId: '348878730663',
  appId: '1:348878730663:web:ab6e9ff9c255e488cf3282',
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
