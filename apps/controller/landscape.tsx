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
  const [fullscreen, setFullscreen] = useState(isFullscreen);
  const [expanded, setExpanded] = useState(() => sessionStorage.getItem("pad-expanded") === "true");
  const [prompt, setPrompt] = useState(false);
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const canFullscreen =
    (page.fullscreenEnabled && typeof root.requestFullscreen === "function") ||
    (page.webkitFullscreenEnabled && typeof root.webkitRequestFullscreen === "function");
  const rotate = mobile && !landscape;
  const mustRotate = rotate && (preparing || playing);
  const open = mustRotate || prompt;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const activeFullscreen = fullscreen || expanded || standalone();

  useEffect(() => {
    const touch = matchMedia("(any-pointer: coarse)");
    const orientation = matchMedia("(orientation: landscape)");
    const update = () => {
      setMobile(touch.matches);
      setLandscape(orientation.matches);
    };
    const changed = () => setFullscreen(isFullscreen());
    touch.addEventListener("change", update);
    orientation.addEventListener("change", update);
    page.addEventListener("fullscreenchange", changed);
    page.addEventListener("webkitfullscreenchange", changed);
    update();
    changed();
    return () => {
      touch.removeEventListener("change", update);
      orientation.removeEventListener("change", update);
      page.removeEventListener("fullscreenchange", changed);
      page.removeEventListener("webkitfullscreenchange", changed);
    };
  }, []);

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
    try {
      if (page.fullscreenEnabled && root.requestFullscreen)
        await root.requestFullscreen({ navigationUI: "hide" });
      else if (canFullscreen) root.webkitRequestFullscreen?.();
      else return;
      setPrompt(false);
    } catch {
      setFailed(true);
      setPrompt(true);
    }
  }

  async function openOptions() {
    if (page.fullscreenElement) {
      await page.exitFullscreen();
    } else if (page.webkitFullscreenElement) {
      page.webkitExitFullscreen?.();
    } else if (expanded) {
      setWide(false);
    } else {
      setFailed(false);
      setPrompt(true);
    }
  }

  const label = fullscreen || expanded ? "Thoát toàn màn hình" : "Bật toàn màn hình";
  return (
    <>
      {!standalone() && (
        <button className="secondary controller-fullscreen" data-playing={playing && !rotate}
          data-expanded={expanded} aria-label={label} title={label} onClick={openOptions}>
          <span aria-hidden="true">{fullscreen || expanded ? "↙" : "⛶"}</span>
        </button>
      )}
      {preparing && mobile && landscape && !activeFullscreen && !open && (
        <aside className="controller-prompt">
          {canFullscreen ? (
            <button className="primary" onClick={openOptions}>Mở tùy chọn toàn màn hình</button>
          ) : (
            <p>Bạn có thể chơi ngay trong trình duyệt.</p>
          )}
        </aside>
      )}
      {!(rotate && playing) && children}
      <dialog ref={dialog} className="controller-gate controller-modal" aria-labelledby={heading}
        onCancel={(event) => {
          event.preventDefault();
          if (!mustRotate) setPrompt(false);
        }}>
        <div className="controller-gate-content">
          <div className="gate-phone" data-rotate={rotate} aria-hidden="true" />
          <h1 id={heading}>{rotate ? "Xoay ngang điện thoại" : "Mở rộng tay cầm"}</h1>
          {rotate ? (
            <>
              <p>Cầm điện thoại theo chiều ngang. Tay cầm sẽ tự mở khi bạn xoay máy.</p>
              <div className="rotate-help">
                <strong>Màn hình vẫn dọc?</strong>
                <p>{ios ? "Mở Trung tâm điều khiển và tắt Khóa hướng dọc." : "Bật tự động xoay trong cài đặt nhanh."}</p>
              </div>
            </>
          ) : (
            <>
              {(!canFullscreen || failed) && (
                <p>{ios ? "Để ẩn thanh Safari, chọn Chia sẻ → Thêm vào MH chính → Mở dưới dạng ứng dụng web, rồi mở tay cầm từ biểu tượng mới." : "Tay cầm có thể lấp đầy vùng hiển thị bên dưới thanh trình duyệt."}</p>
              )}
              <button className="primary controller-modal-action" onClick={canFullscreen && !failed
                ? enterFullscreen : () => { setWide(true); setPrompt(false); }}>
                {canFullscreen && !failed ? "Chạm để bật toàn màn hình" : "Dùng hết vùng hiển thị"}
              </button>
            </>
          )}
          {!mustRotate && <button className="secondary controller-modal-dismiss" onClick={() => setPrompt(false)}>Đóng</button>}
        </div>
      </dialog>
    </>
  );
}
