import { createElement, useState } from "./react.js";
import * as api from "./api.js";
import { Button, Dialog, IconButton } from "./ui.jsx";

/** Contact data in the footer: e-mail, address, social media. */
export default function ContactDialog({ settings, onSaved, onClose }) {
  const [email, setEmail] = useState(settings.email);
  const [address, setAddress] = useState(settings.address);
  const [social, setSocial] = useState([...settings.social, ""]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const links = social.map((s) => s.trim()).filter(Boolean).map((s) => (/^https?:\/\//i.test(s) ? s : `https://${s}`));
      onSaved(await api.saveSettings({ email: email.trim(), address: address.trim(), social: links }));
    } catch (err) {
      setError(api.errorText(err));
      setSaving(false);
    }
  }
  const setLink = (i, value) => {
    const next = social.map((s, x) => (x === i ? value : s));
    setSocial(next.at(-1).trim() ? [...next, ""] : next);
  };

  return (
    <Dialog title="İletişim bilgileri" onClose={onClose}>
      <form onSubmit={save} noValidate className="contact-form">
        <label className="bcms-field">
          <span>E-posta</span>
          <input type="email" data-focus value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="bcms-field">
          <span>Adres</span>
          <input value={address} placeholder="ör. Nürnberg, Deutschland" onChange={(e) => setAddress(e.target.value)} />
        </label>
        <fieldset className="bcms-field">
          <legend>Sosyal medya bağlantıları</legend>
          {social.map((url, i) => (
            <div className="contact-link" key={i}>
              <input type="url" value={url} aria-label={`Bağlantı ${i + 1}`} placeholder="https://www.instagram.com/…" onChange={(e) => setLink(i, e.target.value)} />
              {i < social.length - 1 && <IconButton icon="close" label="Bağlantıyı kaldır" onClick={() => setSocial(social.filter((s, x) => x !== i))} />}
            </div>
          ))}
        </fieldset>
        <p className="bcms-error" role="alert">
          {error}
        </p>
        <footer className="bcms-dialog-foot">
          <Button onClick={onClose}>Vazgeç</Button>
          <Button kind="primary" type="submit" disabled={saving}>
            {saving ? "Kaydediliyor…" : "Kaydet"}
          </Button>
        </footer>
      </form>
    </Dialog>
  );
}
