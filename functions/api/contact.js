export async function onRequestPost(context) {
  const { request, env } = context;

  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };

  try {
    const formData = await request.json();

    // Vérification Cloudflare Turnstile
    const turnstileToken = formData.turnstileToken;
    if (!turnstileToken) {
      return new Response(JSON.stringify({ error: 'Vérification humaine requise' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    if (!env.TURNSTILE_SECRET) {
      return new Response(JSON.stringify({ error: 'TURNSTILE_SECRET manquant' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: turnstileToken }).toString()
    });

    const verifyJson = await verifyRes.json();
    if (!verifyJson.success) {
      return new Response(JSON.stringify({ error: 'Échec de la vérification Turnstile', details: verifyJson['error-codes'] || null }), {
        status: 403,
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    // Honeypot anti-spam
    if (formData.website && String(formData.website).trim() !== '') {
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    if (!env.RESEND_API_KEY) {
      return new Response(JSON.stringify({ error: 'RESEND_API_KEY manquante' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    const isReferral = formData.formType === 'referral';

    const toEmail = isReferral ? 'refere@sanceavet.fr' : 'contact@sanceavet.fr';

    const fromEmail = 'contact@sanceavet.fr';

    let subject, htmlBody;

    if (isReferral) {
      if (
        !formData.vetName ||
        !formData.vetEmail ||
        !formData.clinicName ||
        !formData.ownerName ||
        !formData.patientName ||
        !formData.patientSpecies ||
        !formData.referralReason ||
        !formData.clinicalHistory
      ) {
        return new Response(JSON.stringify({ error: 'Champs requis manquants' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }

      subject = `Référer un patient — ${formData.patientName} (Dr ${formData.vetName})`;

      const careTypeLabels = {
        'prise-en-charge-globale': 'Prise en charge globale',
        'examen-complementaire-isole': 'Examen complémentaire isolé'
      };
      const careTypeLabel = careTypeLabels[formData.careType] || formData.careType || 'Non renseigné';

      const followUpLabels = {
        'veterinaire-traitant': 'Le vétérinaire traitant assure lui-même les suivis',
        'sancea-vet': 'Les suivis sont réalisés par Sancéa Vet'
      };
      const followUpLabel = followUpLabels[formData.followUp] || formData.followUp || 'Non renseigné';

      const sexLabels = {
        'male': 'Mâle',
        'male-castre': 'Mâle castré',
        'femelle': 'Femelle',
        'femelle-sterilisee': 'Femelle stérilisée'
      };
      const sexLabel = sexLabels[formData.patientSex] || formData.patientSex || 'Non renseigné';

      htmlBody = `
<h3>Référer un patient</h3>

<b>Vétérinaire:</b> ${escapeHtml(formData.vetName)}<br>
<b>Email:</b> ${escapeHtml(formData.vetEmail)}<br>
<b>Téléphone:</b> ${escapeHtml(formData.vetPhone || 'Non renseigné')}<br>
<b>Clinique:</b> ${escapeHtml(formData.clinicName)}<br>
<b>Adresse clinique:</b> ${escapeHtml(formData.clinicAddress || 'Non renseignée')}<br>

<h4>Propriétaire</h4>
Nom: ${escapeHtml(formData.ownerName)}<br>
Téléphone: ${escapeHtml(formData.ownerPhone || 'Non renseigné')}<br>

<h4>Patient</h4>
Nom: ${escapeHtml(formData.patientName)}<br>
Espèce: ${escapeHtml(formData.patientSpecies)}<br>
Race: ${escapeHtml(formData.patientBreed || 'Non renseignée')}<br>
Âge: ${escapeHtml(formData.patientAge || 'Non renseigné')}<br>
Sexe: ${escapeHtml(sexLabel)}<br>
Poids: ${formData.patientWeight ? escapeHtml(formData.patientWeight) + ' kg' : 'Non renseigné'}<br>

<h4>Motif</h4>
${escapeHtml(formData.referralReason)}<br>
<b>Type de prise en charge souhaité:</b> ${escapeHtml(careTypeLabel)}<br>
<b>Suivi (hors suivi spécialisé):</b> ${escapeHtml(followUpLabel)}

<h4>Historique</h4>
${escapeHtml(formData.clinicalHistory).replace(/\n/g, '<br>')}
${formData.treatments ? `
<h4>Traitements en cours</h4>
${escapeHtml(formData.treatments).replace(/\n/g, '<br>')}
` : ''}${formData.additionalInfo ? `
<h4>Informations complémentaires</h4>
${escapeHtml(formData.additionalInfo).replace(/\n/g, '<br>')}
` : ''}`;
    } else {
      if (!formData.name || !formData.email || !formData.message) {
        return new Response(JSON.stringify({ error: 'Champs requis manquants' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }

      subject = `Nouveau message de ${formData.name}`;

      htmlBody = `
<h3>Nouveau message</h3>

Nom: ${escapeHtml(formData.name)}<br>
Email: ${escapeHtml(formData.email)}<br>

Message:<br>
${escapeHtml(formData.message).replace(/\n/g, '<br>')}
`;
    }

    const resendPayload = {
      from: fromEmail,
      to: [toEmail],
      reply_to: isReferral ? formData.vetEmail : formData.email,
      subject,
      html: htmlBody
    };

    // Ajouter les pièces jointes si présentes (avec validation)
    if (isReferral && formData.attachments && Array.isArray(formData.attachments) && formData.attachments.length > 0) {
      const attachments = formData.attachments;
      const MAX_FILES = 5;
      const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 Mo
      const allowedExt = ['.pdf', '.jpg', '.jpeg', '.png'];

      if (attachments.length > MAX_FILES) {
        return new Response(JSON.stringify({ error: `Maximum ${MAX_FILES} fichiers autorisés` }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', ...corsHeaders }
        });
      }

      function base64ByteSize(b64) {
        if (!b64 || typeof b64 !== 'string') return 0;
        const len = b64.length;
        const padding = b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0);
        return Math.floor((len * 3) / 4) - padding;
      }

      for (const att of attachments) {
        if (!att || !att.filename || !att.content || typeof att.content !== 'string') {
          return new Response(JSON.stringify({ error: 'Fichier invalide : nom ou contenu manquant' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const name = String(att.filename).toLowerCase();
        const ext = name.includes('.') ? name.substring(name.lastIndexOf('.')) : '';
        if (!allowedExt.includes(ext)) {
          return new Response(JSON.stringify({ error: `Type de fichier non autorisé: ${ext}` }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }

        const size = base64ByteSize(att.content);
        if (size > MAX_FILE_BYTES) {
          return new Response(JSON.stringify({ error: `Fichier trop volumineux: ${att.filename} (${Math.ceil(size / (1024 * 1024))} Mo)` }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', ...corsHeaders }
          });
        }
      }

      // Le client envoie `content` encodé en base64. On forwarde avec le flag d'encodage.
      resendPayload.attachments = attachments.map(att => ({
        filename: att.filename,
        content: att.content,
        encoding: 'base64'
      }));
    }

    // Le portail de la clinique lit la demande sans relire le mail : une pièce
    // « refere.json » signée porte les champs tels que saisis et l'empreinte de
    // chaque pièce jointe (voir refereSigne plus bas). Sans la clé, le mail part
    // comme avant ; une erreur ici n'empêche jamais l'envoi du mail.
    if (isReferral && env.REFERE_PORTAIL_CLE) {
      try {
        const signe = await refereSigne(formData, env.REFERE_PORTAIL_CLE);
        resendPayload.attachments = (resendPayload.attachments || []).concat([{
          filename: 'refere.json',
          content: signe,
          encoding: 'base64'
        }]);
      } catch (e) {
        console.error('refere.json non joint :', e && e.message);
      }
    }

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(resendPayload)
    });

    if (!res.ok) {
      // Le texte brut de Resend (JSON en anglais) s'affichait tel quel dans le
      // bandeau : on en tire un message lisible, détail entre parenthèses.
      const brut = await res.text();
      let detail = '';
      try { detail = (JSON.parse(brut) || {}).message || ''; } catch (e) { detail = ''; }
      console.error('Resend', res.status, brut.slice(0, 500));
      const err = `L'e-mail n'a pas pu être envoyé (erreur ${res.status}${detail ? ' : ' + String(detail).slice(0, 200) : ''}). Réessayez ou envoyez le dossier à ${toEmail}.`;
      return new Response(JSON.stringify({ error: err }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', ...corsHeaders }
      });
    }

    const data = await res.json();

    return new Response(JSON.stringify({
      success: true,
      id: data.id
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', ...corsHeaders }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', ...corsHeaders }
    });
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    }
  });
}

// ── refere.json : la demande de référé, lisible par le portail ──────────────
//
// Contenu (base64 d'un JSON) : {"donnees": "<texte JSON>", "signature": "<hex>"}
// signature = HMAC-SHA256(REFERE_PORTAIL_CLE, donnees), la même clé que
// REFERES_SITE_CLE au .env du serveur. Le portail refuse une demande dont la
// signature ne colle pas, et ne prend une pièce jointe que si son empreinte
// SHA-256 est dans `pieces` : un mail forgé ou retouché en route ne crée rien.
const REFERE_CHAMPS = [
  'vetName', 'vetEmail', 'vetPhone', 'clinicName', 'clinicAddress',
  'ownerName', 'ownerPhone', 'patientName', 'patientSpecies', 'patientBreed',
  'patientAge', 'patientSex', 'patientWeight', 'referralReason', 'clinicalHistory',
  'treatments', 'additionalInfo', 'careType', 'followUp'
];

async function refereSigne(formData, cle) {
  const champs = {};
  for (const k of REFERE_CHAMPS) {
    champs[k] = formData[k] == null ? '' : String(formData[k]).slice(0, 20000);
  }
  const pieces = [];
  for (const att of (Array.isArray(formData.attachments) ? formData.attachments : [])) {
    // Décoder et hacher ici plusieurs Mo dépassait le temps de calcul d'une
    // fonction Pages (10 ms) : l'envoi échouait dès qu'une pièce était jointe.
    // Le navigateur calcule l'empreinte ; le portail la confronte au fichier
    // reçu et écarte la pièce si elle ne correspond pas.
    // Secours : une page ouverte avant une mise à jour (ou un navigateur sans
    // crypto.subtle) n'envoie pas d'empreinte ; on la calcule alors ici, sans
    // quoi le portail écarte la pièce (« absente du mail »).
    let sha = String(att.sha256 || '').toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(sha)) {
      try {
        sha = hex(await crypto.subtle.digest('SHA-256', base64VersOctets(att.content)));
      } catch (e) {
        sha = '';
      }
    }
    pieces.push({
      nom: String(att.filename).slice(0, 200),
      octets: tailleBase64(att.content),
      sha256: sha
    });
  }
  const donnees = JSON.stringify({
    v: 1,
    id: crypto.randomUUID(),
    envoye_le: new Date().toISOString(),
    consentement: formData.consent === true,
    champs,
    pieces
  });
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(cle),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = hex(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(donnees)));
  return octetsVersBase64(new TextEncoder().encode(JSON.stringify({ donnees, signature })));
}

function base64VersOctets(b64) {
  const brut = atob(String(b64 || ''));
  const sortie = new Uint8Array(brut.length);
  for (let i = 0; i < brut.length; i++) sortie[i] = brut.charCodeAt(i);
  return sortie;
}

function tailleBase64(b64) {
  const s = String(b64 || '');
  const bourrage = s.endsWith('==') ? 2 : (s.endsWith('=') ? 1 : 0);
  return Math.max(0, Math.floor((s.length * 3) / 4) - bourrage);
}

function octetsVersBase64(octets) {
  let brut = '';
  for (let i = 0; i < octets.length; i += 0x8000) {
    brut += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000));
  }
  return btoa(brut);
}

function hex(tampon) {
  return [...new Uint8Array(tampon)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function escapeHtml(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}