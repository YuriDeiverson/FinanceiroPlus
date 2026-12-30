import { useEffect, useState } from "react";
import { Download, WifiOff, X } from "lucide-react";

interface InstallEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export default function PwaStatus() {
  const [online, setOnline] = useState(navigator.onLine);
  const [install, setInstall] = useState<InstallEvent | null>(null);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [instructions, setInstructions] = useState(false);
  const [installing, setInstalling] = useState(false);
  const standalone = window.matchMedia("(display-mode: standalone)").matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  useEffect(() => {
    const offline = () => setOnline(false);
    const online = () => setOnline(true);
    const prompt = (event: Event) => { event.preventDefault(); setInstall(event as InstallEvent); };
    const installed = () => { setInstall(null); setDismissed(true); };
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    window.addEventListener("beforeinstallprompt", prompt);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      window.removeEventListener("beforeinstallprompt", prompt);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
    let disposed = false;
    let registration: ServiceWorkerRegistration | undefined;
    const watch = () => {
      const worker = registration?.installing;
      if (!worker) return;
      worker.addEventListener("statechange", () => {
        if (!disposed && worker.state === "installed" && navigator.serviceWorker.controller) setWaiting(registration?.waiting || null);
      });
    };
    const check = () => { if (document.visibilityState === "visible") void registration?.update().catch(() => {}); };
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then(result => {
      if (disposed) return;
      registration = result;
      if (result.waiting) setWaiting(result.waiting);
      result.addEventListener("updatefound", watch);
      watch();
    }).catch(error => console.warn("PWA indisponível neste navegador:", error));
    document.addEventListener("visibilitychange", check);
    return () => { disposed = true; registration?.removeEventListener("updatefound", watch); document.removeEventListener("visibilitychange", check); };
  }, []);

  async function installApp() {
    if (!install) { setInstructions(true); return; }
    setInstalling(true);
    try { await install.prompt(); await install.userChoice; setInstall(null); }
    catch { setInstructions(true); }
    finally { setInstalling(false); }
  }

  return <div className="pwa-status">
    {!online && <div className="connection-notice" role="status"><WifiOff size={18} /><span>Sem conexão. Conecte-se para carregar dados e salvar lançamentos.</span></div>}
    {waiting && <div className="install-notice" role="status"><span>Uma nova versão está pronta. Salve seus lançamentos antes de atualizar.</span><button onClick={() => { navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true }); waiting.postMessage({ type: "SKIP_WAITING" }); }}>Atualizar</button><button className="icon-button" aria-label="Atualizar mais tarde" onClick={() => setWaiting(null)}><X size={18} /></button></div>}
    {!standalone && !dismissed && (install || ios) && <div className="install-notice"><Download size={20} /><span>{instructions ? "No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início." : "Tenha o Financeiro+ na tela inicial."}</span>{!instructions && <button disabled={installing} onClick={() => void installApp()}>Instalar</button>}<button className="icon-button" aria-label="Dispensar instalação" onClick={() => setDismissed(true)}><X size={18} /></button></div>}
  </div>;
}
