/* 測試前準備：把 Firebase SDK 改成從本機載入，並產生測試用規則 */
import fs from 'node:fs';
fs.mkdirSync('sdk', { recursive: true });
for (const f of ['app', 'auth', 'firestore']) fs.writeFileSync(`sdk/firebase-${f}.js`, fs.readFileSync(`node_modules/firebase/firebase-${f}.js`, 'utf8').replaceAll('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js', './firebase-app.js'));
const add = fs.readFileSync('../firestore-english.rules', 'utf8').replaceAll('老師的帳號@gmail.com', 'teacher@example.com');
fs.writeFileSync('firestore.rules', `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() { return request.auth != null && 'google.com' in request.auth.token.firebase.identities; }
    function me() { return request.auth.uid; }
${add}
  }
}
`);
