// api/chat.js
import admin from 'firebase-admin';

// Initialize Firebase Admin only once
if (!admin.apps.length) {
  const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '{}');
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).send({ error: 'Method not allowed' });

  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer (.*)$/);
  if (!match) return res.status(401).json({ error: 'Missing auth token' });

  const idToken = match[1];

  try {
    // Verify Firebase ID token
    const decoded = await admin.auth().verifyIdToken(idToken);
    // you can check decoded.uid, and roles via Firestore if you want

    const { message } = req.body || {};
    if (!message) return res.status(400).json({ error: 'No message provided' });

    // Call OpenAI — keep your OPENAI_API_KEY in Vercel env
    const openaiKey = process.env.OPENAI_API_KEY;
    if (!openaiKey) return res.status(500).json({ error: 'OpenAI API key missing on server' });

    const payload = {
      model: "gpt-4o-mini", // you can change to preferred model
      messages: [
        { role: "system", content: "You are ZOUL, a calm futuristic assistant. Keep replies concise and helpful." },
        { role: "user", content: message }
      ],
      max_tokens: 600
    };

    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${openaiKey}`
      },
      body: JSON.stringify(payload)
    });

    if (!r.ok) {
      const errText = await r.text();
      console.error("OpenAI error", errText);
      return res.status(500).json({ error: 'OpenAI error', detail: errText });
    }

    const j = await r.json();
    const reply = j.choices?.[0]?.message?.content || (j?.choices?.[0]?.text) || 'No reply';

    return res.json({ reply });
  } catch (err) {
    console.error(err);
    return res.status(401).json({ error: 'Invalid token or server error', details: err.message });
  }
}
