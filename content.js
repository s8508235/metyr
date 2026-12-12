const OVERLAY_ID = "ai-translation-overlay";
const MAX_ITEMS = 3;

const queue = [];       // { text, isError }, queue[0] is the one on screen
let loadingText = null; // loading status, never takes a slot in the queue

// 1. Listen for the Keyboard Shortcut (Ctrl+D) from Background Script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "triggerTranslation") {
    const selection = window.getSelection().toString().trim();
    if (selection) {
      chrome.runtime.sendMessage({ action: "startTranslation", text: selection });
    }
  } else if (request.action === "showLoading") {
    loadingText = request.text || "Translating...";
    render();
  } else if (request.action === "showResult") {
    addItem(request.text);
  } else if (request.action === "showError") {
    addItem(request.text, true);
  }
});

// Prevent default browser bookmarking for Ctrl+D if text is selected
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
    if (window.getSelection().toString().trim()) {
      e.preventDefault();
    }
  }
});

function addItem(text, isError = false) {
  loadingText = null;
  queue.push({ text, isError });
  if (queue.length > MAX_ITEMS) queue.shift(); // full: drop the oldest
  render();
}

function dismissCurrent() {
  if (!queue.length) return; // nothing to erase while only loading
  queue.shift();
  render();
}

function render() {
  let overlay = document.getElementById(OVERLAY_ID);

  if (!queue.length && loadingText === null) {
    overlay?.remove();
    return;
  }

  if (!overlay) overlay = createOverlay();

  const [textEl, footerEl] = overlay.firstChild.children;
  const current = queue[0];
  const text = String(current ? current.text : loadingText);

  // Only touch the text when it changes, so a new arrival
  // doesn't wipe what the user is currently selecting.
  if (textEl.textContent !== text) textEl.textContent = text;

  overlay.style.borderLeft = current?.isError ? "4px solid #FF3B30" : "4px solid #007AFF";

  const hints = [];
  if (current) {
    if (queue.length > 1) hints.push(`1 / ${queue.length}`);
    if (loadingText !== null) hints.push(loadingText);
    hints.push(queue.length > 1 ? "Double-click for next" : "Double-click to close");
  }
  footerEl.textContent = hints.join(" · ");
  footerEl.style.display = hints.length ? "block" : "none";

  keepInViewport(overlay);
}

function createOverlay() {
  const overlay = document.createElement("div");
  overlay.id = OVERLAY_ID;
  Object.assign(overlay.style, {
    position: "fixed",
    bottom: "20px",
    right: "20px",
    padding: "15px", // this ring is the drag handle
    backgroundColor: "#1e1e1e",
    color: "#ffffff",
    borderRadius: "8px",
    zIndex: "1000000",
    maxWidth: "350px",
    boxShadow: "0 4px 15px rgba(0,0,0,0.4)",
    fontFamily: "sans-serif",
    fontSize: "14px",
    lineHeight: "1.6",
    cursor: "grab",
    userSelect: "none"
  });

  const content = document.createElement("div");
  content.style.cursor = "auto";

  const textEl = document.createElement("div");
  Object.assign(textEl.style, {
    userSelect: "text",
    cursor: "text",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere"
  });

  const footerEl = document.createElement("div");
  Object.assign(footerEl.style, {
    fontSize: "10px",
    marginTop: "8px",
    opacity: "0.6"
  });

  content.append(textEl, footerEl);
  overlay.appendChild(content);

  // Stop a double-click from also highlighting a word
  overlay.addEventListener("mousedown", (e) => {
    if (e.detail > 1) e.preventDefault();
  });
  overlay.addEventListener("dblclick", dismissCurrent);

  document.body.appendChild(overlay);
  makeElementDraggable(overlay);
  return overlay;
}

function makeElementDraggable(el) {
  let lastX = 0;
  let lastY = 0;

  el.addEventListener("mousedown", (e) => {
    // e.target is el only on the padding/border, not on the content inside
    if (e.target !== el || e.button !== 0) return;
    e.preventDefault();
    lastX = e.clientX;
    lastY = e.clientY;
    el.style.cursor = "grabbing";
    document.addEventListener("mousemove", drag);
    document.addEventListener("mouseup", stopDrag);
  });

  function drag(e) {
    e.preventDefault();
    moveTo(el, el.offsetLeft + e.clientX - lastX, el.offsetTop + e.clientY - lastY);
    lastX = e.clientX;
    lastY = e.clientY;
  }

  function stopDrag() {
    el.style.cursor = "grab";
    document.removeEventListener("mousemove", drag);
    document.removeEventListener("mouseup", stopDrag);
  }
}

// Position the element, restricted to the window
function moveTo(el, left, top) {
  const maxLeft = window.innerWidth - el.offsetWidth;
  const maxTop = window.innerHeight - el.offsetHeight;
  el.style.bottom = "auto";
  el.style.right = "auto";
  el.style.left = Math.max(0, Math.min(left, maxLeft)) + "px";
  el.style.top = Math.max(0, Math.min(top, maxTop)) + "px";
}

// After a drag, a longer message could spill off screen; pull it back
function keepInViewport(el) {
  if (el.style.top && el.style.top !== "auto") {
    moveTo(el, el.offsetLeft, el.offsetTop);
  }
}
