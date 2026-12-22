import React, { useEffect, useRef } from "react";
import { BookOpen, Box, Store, Info, Activity } from "lucide-react";
import {colorFor} from "./brand-identity.js";
import marks from "./marks.json";
import masks from "./brand-masks.json";

function LogoMark({ name }) {
  const slug = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = marks[slug];
  const mask = masks[slug];
  if (mask) {
    const [ratio, bytes] = mask;
    const image = "url(data:image/webp;base64," + bytes + ") center / contain no-repeat";
    return <div key={name} className="watermark" role="img" aria-label={name} title={name}
      style={{width:Math.min(140,ratio*40),height:40,backgroundColor:"currentColor",mask:image,WebkitMask:image}} />;
  }
  const standalone = [
    "asus",
    "samsung",
    "intel",
    "nzxt",
    "toshiba",
    "amd",
    "sony",
    "seagate",
    "dell",
    "3m", "avm", "cisco", "fujitsu", "hitachi", "linksys", "nec", "netgear",
    "panasonic", "qnap", "supermicro", "synology",
  ].includes(slug);
  return (
    <div key={name} className="watermark" role="img" aria-label={name} title={name}>
      {path && (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={standalone ? "solo" : ""}
        >
          <path d={path} fill="currentColor" />
        </svg>
      )}
      {(!standalone || !path) && <b>{name}</b>}
    </div>
  );
}
function wave(canvas, from, to, transitioning) {
  const ctx = canvas.getContext("2d");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let width, height, size, cols, cells;
  let raf, visible=false;
  const start = performance.now();

  function resize() {
    width = canvas.width = canvas.clientWidth;
    height = canvas.height = canvas.clientHeight;
    if (!width || !height) {
      cells = [];
      return;
    }
    size = height / 4;
    cols = Math.ceil(width / size);
    cells = Array.from({ length: cols * 4 }, (_, index) => {
      const x = index % cols;
      const y = Math.floor(index / cols);
      const delay =
        (1.02 * (cols - 1 - x)) / cols +
        y * 0.041 +
        0.038 * Math.sin(x * 1.7 + y * 2.7);
      return {
        x, y, delay,
        cycle: -1,
        duration: 3 + Math.random() * 5,
        offset: Math.random() * 6,
        visible: false,
        opacity: 0,
      };
    });
  }

  function frame(now) {
    if (!visible || document.hidden) return;
    ctx.clearRect(0, 0, width, height);
    const t = (now - start) / 1000;
    if (width && height && !document.hidden) {
      for (const cell of cells) {
        const { x, y, delay } = cell;
        const progress = transitioning
          ? Math.max(0, Math.min(1, (t - delay) / 0.49))
          : 1;
        const cx = x * size + size / 2;
        const cy = y * size + size / 2;
        const radius = size / 2;
        const square = (extent, color) => {
          ctx.fillStyle = color;
          ctx.fillRect(cx - extent, cy - extent, extent * 2, extent * 2);
        };

        if (progress < 1) {
          square(radius + 0.7, from);
          if (progress > 0) {
            const bloom = Math.sin(Math.PI * progress);
            square(radius + 0.6, progress < 0.44 ? from : to);
            square(radius * bloom, "rgba(255,255,255,.9)");
            square(radius * bloom * 0.82, progress < 0.44 ? to : from);
            square(radius * Math.min(1, progress * 1.6), to);
            if (progress < 0.68)
              square(radius * (0.68 - progress) * 0.85, from);
          }
          continue;
        }

        // Each cell begins breathing as soon as the wave clears that cell.
        const elapsed = t - (transitioning ? delay + 0.49 : 0);
        const phase = (elapsed + cell.offset) / cell.duration;
        const cycle = Math.floor(phase);
        if (cycle !== cell.cycle) {
          cell.cycle = cycle;
          cell.visible = Math.random() < 0.22;
          cell.opacity = 0.06 + Math.random() * 0.10;
        }
        if (!cell.visible) continue;
        const fade = Math.sin(Math.PI * (phase - cycle)) ** 2 * Math.min(1, elapsed / 0.65);
        ctx.globalAlpha=fade*cell.opacity;
        square(radius,"white");
        ctx.globalAlpha=1;
      }
    }
    if (!motion.matches) raf = requestAnimationFrame(frame);
  }

  const observer = new ResizeObserver(resize);
  resize();
  observer.observe(canvas);
  const refresh = () => {
    cancelAnimationFrame(raf);
    if (motion.matches) ctx.clearRect(0, 0, width, height);
    else if (visible && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const viewport=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh()});
  viewport.observe(canvas);
  document.addEventListener("visibilitychange",refresh);
  motion.addEventListener("change", refresh);
  refresh();
  return () => {
    cancelAnimationFrame(raf);
    viewport.disconnect();document.removeEventListener("visibilitychange",refresh);
    observer.disconnect();
    motion.removeEventListener("change", refresh);
    ctx.clearRect(0, 0, width, height);
  };
}
export function BrandHeader({ brand, go, screen }) {
  const baseColor = "#1f73c2";
  const sections = useRef(null);
  useEffect(() => {
    const bar = sections.current, tab = bar?.querySelector(".active");
    if (!tab || bar.scrollWidth <= bar.clientWidth) return;
    const view = bar.getBoundingClientRect(), current = tab.getBoundingClientRect();
    if (current.right > view.right || current.left < view.left)
      bar.scrollLeft += (current.left + current.right - view.left - view.right) / 2;
  }, [screen, brand]);
  const color = brand ? colorFor(brand) : baseColor;
  const prev = useRef(color),
    ref = useRef(null);
  useEffect(() => {
    const from = prev.current;
    prev.current = color;
    return wave(
      ref.current,
      from === color ? baseColor : from,
      color,
      from !== color || Boolean(brand),
    );
  }, [brand, color, baseColor]);
  let rgb = color.match(/[0-9a-f]{2}/gi).map((x) => parseInt(x, 16));
  let light = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 > 139;
  return (
    <div
      className={"brandstrip " + (brand ? "" : "neutral")}
      style={{ background: color, color: light ? "#10191c" : "#fff" }}
    >
      <canvas ref={ref} aria-hidden="true" />
      <div className="wrap row">
        <div className="stripnav" ref={sections} role="navigation" aria-label="Разделы ByteBridge">
          {[
            [Store, "Объявления", "home"],
            [Box, "Конфигуратор", "build"],
            [Activity, "ByteBridge Tester", "tester"],
            [BookOpen, "Журнал", "hub"],
            [Info, "О ByteBridge", "about"],
          ].map(([Icon, title, key]) => (
            <button
              key={key}
              aria-current={screen === key ? "page" : undefined}
              aria-label={title}
              className={
                screen === key ||
                (key === "hub" && ["pc-guide", "notebook-guide", "why-bytebridge", "gpu-guide", "tester-guide"].includes(screen)) ||
                (key === "home" && ["catalog", "lot"].includes(screen))
                  ? "active"
                  : ""
              }
              onClick={() => go(key)}
            >
              <Icon size={18} />
              {key === "tester" ? <><span className="tt-nav-full">{title}</span><span className="tt-nav-short">Тестер</span></> : title}
            </button>
          ))}
        </div>
        {brand && <LogoMark name={brand} />}
      </div>
    </div>
  );
}
