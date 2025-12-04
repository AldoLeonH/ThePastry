// config.js
// Conectar tu panel a Firebase

const firebaseConfig = {
  apiKey: "AIzaSyAA6rlVub8D9OxIWGZYKXywO2TSxLw2NVM",
  authDomain: "thepastry-9fb83.firebaseapp.com",
  projectId: "thepastry-9fb83",
  storageBucket: "thepastry-9fb83.firebasestorage.app",
  messagingSenderId: "809471870444",
  appId: "1:809471870444:web:da6e1041c03b409e766cc9",
  measurementId: "G-WMTMTM5VSW"
};

// Inicializar Firebase
firebase.initializeApp(firebaseConfig);

// Instancia de Firestore (tu base de datos)
const db = firebase.firestore();
