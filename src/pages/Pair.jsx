import { useEffect, useRef, useState } from 'react';
import { Link } from '../link/Link.js';
import { attach, useSession } from '../link/session.js';
import { QR, Scanner } from '../components/QR.jsx';
const copy = t => navigator.clipboard?.writeText(t);
export default function Pair({ go }) {
  const s = useSession(), [role, setRole] = useState(null), [code, setCode] = useState(''), [reply, setReply] = useState(''), [scan, setScan] = useState(false), [err, setErr] = useState(''), [stun, setStun] = useState(true), link = useRef(), input = useRef();
  useEffect(() => { if (s.connected) go(role === 'camera' ? 'live' : 'admin'); }, [s.connected]);
  const startCamera = async () => { setRole('camera'); setErr(''); try { const l = new Link({ stun }); link.current = l; attach(l, 'camera'); setCode(await l.createOffer()); } catch (e) { setErr(e.message); } };
  const adminAccept = async c => { setScan(false); setErr(''); try { const l = new Link({ stun }); link.current = l; attach(l, 'admin'); setReply(await l.acceptOffer(c)); } catch { setErr('That code was not recognised. Ask the camera phone for a fresh code.'); } };
  const cameraAccept = async c => { setScan(false); setErr(''); try { await link.current.acceptAnswer(c); } catch { setErr('That reply code was not recognised. Ask the admin device to try again.'); } };
  return (
    <section className="page narrow"><h2>Connect two devices</h2>
      <p className="muted">One phone stays on the tripod as the camera. The other device (phone, tablet or laptop) is the admin and controls everything from a distance. Both devices need the app open. Nothing goes through a server of ours.</p>
      {!role && <div className="choices"><button onClick={startCamera}><b>This is the camera</b><small>Fixed on the tripod, runs the AI and records</small></button><button className="alt" onClick={() => setRole('admin')}><b>This is the admin</b><small>Calibrates, watches and reviews remotely</small></button></div>}
      {role === 'camera' && <div className="steps-list">
        <h3>First, show this code to the admin device</h3>{code ? <><QR text={code} /><div className="row"><button className="ghost" onClick={() => copy(code)}>Copy code</button></div></> : <p>Preparing…</p>}
        <h3>Then enter the reply it shows</h3>
        {scan ? <Scanner onCode={cameraAccept} onClose={() => setScan(false)} /> : <><div className="row"><button onClick={() => setScan(true)}>Scan reply</button></div><textarea ref={input} rows={2} placeholder="Or paste the reply code here" /><div className="row"><button className="ghost" onClick={() => cameraAccept(input.current.value)}>Connect with pasted code</button></div></>}</div>}
      {role === 'admin' && <div className="steps-list">
        {!reply ? <><h3>Get the camera phone's code</h3>{scan ? <Scanner onCode={adminAccept} onClose={() => setScan(false)} /> : <><div className="row"><button onClick={() => setScan(true)}>Scan code</button></div><textarea ref={input} rows={2} placeholder="Or paste the camera's code here" /><div className="row"><button className="ghost" onClick={() => adminAccept(input.current.value)}>Use pasted code</button></div></>}</>
          : <><h3>Show this reply to the camera phone</h3><QR text={reply} /><div className="row"><button className="ghost" onClick={() => copy(reply)}>Copy reply</button></div><p className="muted">Waiting for the camera phone to connect…</p></>}</div>}
      {err && <p className="warn">{err}</p>}
      {!role && <label className="chk"><input type="checkbox" checked={stun} onChange={e => setStun(e.target.checked)} /><span>Allow a public helper server (Google STUN) so devices on different networks can find each other. It sees connection details only, never video.</span></label>}
      <p className="muted small">For the most reliable link, put both devices on the same Wi-Fi, or on a hotspot from the admin's phone.</p>
      <div className="row"><button className="ghost" onClick={() => go('home')}>Back</button></div>
    </section>);
}
