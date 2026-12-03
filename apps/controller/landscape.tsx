import { useEffect, useId, useRef, useState, type ReactNode } from "react";

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => void;
};
type FullscreenRoot = HTMLElement & { webkitRequestFullscreen?: () => void };

const page = document as FullscreenDocument;
const root = page.documentElement as FullscreenRoot;
const isFullscreen = () => Boolean(page.fullscreenElement ?? page.webkitFullscreenElement);
const standalone = () =>
  matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function LandscapeController({
  children,
  preparing,
  playing,
}: {
  children: ReactNode;
  preparing: boolean;
  playing: boolean;
}) {
  const [mobile, setMobile] = useState(() => matchMedia("(any-pointer: coarse)").matches);
  const [landscape, setLandscape] = useState(() => matchMedia("(orientation: landscape)").matches);
  const lastLandscape = useRef(landscape);
  const [fullscreen, setFullscreen] = useState(isFullscreen);
  const [expanded, setExpanded] = useState(() => sessionStorage.getItem("pad-expanded") === "true");
  const [prompt, setPrompt] = useState(false);
  const [hint, setHint] = useState(false);
  const canPrompt = preparing || playing;
  const mode = useRef(canPrompt);
  mode.current = canPrompt;
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const canFullscreen =
    (page.fullscreenEnabled && typeof root.requestFullscreen === "function") ||
    (page.webkitFullscreenEnabled && typeof root.webkitRequestFullscreen === "function");
  const rotate = mobile && !landscape;
  const mustRotate = rotate && (preparing || playing);
  const open = mustRotate || (canPrompt && prompt && !expanded && !fullscreen);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  useEffect(() => {
    const touch = matchMedia("(any-pointer: coarse)");
    const orientation = matchMedia("(orientation: landscape)");
    const editing = () => page.activeElement?.matches("input, textarea, select, [contenteditable=true]");
    const update = () => {
      setMobile(touch.matches);
      if (editing()) return;
      const angle = window.orientation;
      const wide = ios && typeof angle === "number" ? Math.abs(angle) === 90 : orientation.matches;
      if (lastLandscape.current === wide) return;
      lastLandscape.current = wide;
      setLandscape(wide);
      if (mode.current) setPrompt(wide && touch.matches && !isFullscreen() &&
        sessionStorage.getItem("pad-expanded") !== "true" && !standalone());
    };
    const changed = () => setFullscreen(isFullscreen());
    touch.addEventListener("change", update);
    orientation.addEventListener("change", update);
    window.addEventListener("orientationchange", update);
    page.addEventListener("fullscreenchange", changed);
    page.addEventListener("webkitfullscreenchange", changed);
    update();
    changed();
    return () => {
      touch.removeEventListener("change", update);
      orientation.removeEventListener("change", update);
      window.removeEventListener("orientationchange", update);
      page.removeEventListener("fullscreenchange", changed);
      page.removeEventListener("webkitfullscreenchange", changed);
    };
  }, [ios]);

  useEffect(() => { if (!canPrompt) setPrompt(false); }, [canPrompt]);

  useEffect(() => {
    const modal = dialog.current;
    if (open && modal && !modal.open) modal.showModal();
    if (!open && modal?.open) modal.close();
  }, [open]);

  function setWide(value: boolean) {
    sessionStorage.setItem("pad-expanded", String(value));
    setExpanded(value);
  }

  async function enterFullscreen() {
    setPrompt(false);
    try {
      if (page.fullscreenEnabled && root.requestFullscreen)
        await root.requestFullscreen({ navigationUI: "hide" });
      else if (canFullscreen) root.webkitRequestFullscreen?.();
      else {
        setWide(true);
        setHint(ios && !standalone());
      }
    } catch {
      setWide(true);
      setHint(ios && !standalone());
    }
  }

  async function openOptions() {
    if (page.fullscreenElement) {
      await page.exitFullscreen();
    } else if (page.webkitFullscreenElement) {
      page.webkitExitFullscreen?.();
    } else if (expanded) {
      setWide(false);
      setHint(false);
    } else {
      await enterFullscreen();
    }
  }

  const label = fullscreen || expanded ? "Thoát toàn màn hình" : "Bật toàn màn hình";
  return (
    <>
        <button className="secondary controller-fullscreen" data-playing={playing && !rotate}
          data-expanded={expanded} aria-label={label} title={label} onClick={openOptions}>
          <span aria-hidden="true">{fullscreen || expanded ? "↙" : "⛶"}</span>
        </button>
      {!(rotate && playing) && children}
      {hint && !open && <aside className="controller-install-hint" role="status">
        <span>Để ẩn thanh Safari, chọn Chia sẻ → Thêm vào Màn hình chính, rồi mở tay cầm từ biểu tượng mới.</span>
        <button type="button" className="secondary compact" aria-label="Đóng hướng dẫn iPhone" onClick={() => setHint(false)}>×</button>
      </aside>}
      <dialog ref={dialog} className="controller-gate controller-modal" aria-labelledby={heading}
        onCancel={(event) => {
          event.preventDefault();
          if (!mustRotate) setPrompt(false);
        }}>
        <div className="controller-gate-content">
          <div className="gate-phone" data-rotate={mustRotate} aria-hidden="true" />
          <h1 id={heading}>{mustRotate ? "Xoay ngang điện thoại" : "Mở rộng tay cầm"}</h1>
          {mustRotate ? (
            <>
              <p>Cầm điện thoại theo chiều ngang. Tay cầm sẽ tự mở khi bạn xoay máy.</p>
              <div className="rotate-help">
                <strong>Màn hình vẫn dọc?</strong>
                <p>{ios ? "Mở Trung tâm điều khiển và tắt Khóa hướng dọc." : "Bật tự động xoay trong cài đặt nhanh."}</p>
              </div>
            </>
          ) : (
            <>
              {!canFullscreen && (
                <p>{ios ? "Để ẩn thanh Safari, chọn Chia sẻ → Thêm vào MH chính → Mở dưới dạng ứng dụng web, rồi mở tay cầm từ biểu tượng mới." : "Tay cầm có thể lấp đầy vùng hiển thị bên dưới thanh trình duyệt."}</p>
              )}
              <button className="primary controller-modal-action" onClick={enterFullscreen}>
                {canFullscreen ? "Chạm để bật toàn màn hình" : "Dùng hết vùng hiển thị"}
              </button>
            </>
          )}
          {!mustRotate && <button className="secondary controller-modal-dismiss" onClick={() => setPrompt(false)}>Đóng</button>}
        </div>
      </dialog>
    </>
  );
}
