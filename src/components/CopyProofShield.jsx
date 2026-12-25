import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';

function CopyProofShield() {
  const { pathname } = useLocation();
  const isAdmin = pathname.startsWith('/admin');
  const [showSecurityAlert, setShowSecurityAlert] = useState(false);
  const [isBlurred, setIsBlurred] = useState(false);

  useEffect(() => {
    if (isAdmin) {
      document.body.classList.add('admin-mode');
      setIsBlurred(false);
      return;
    } else {
      document.body.classList.remove('admin-mode');
    }

    const triggerAlert = () => {
      setShowSecurityAlert(true);
      setTimeout(() => setShowSecurityAlert(false), 3000);
    };

    const isEditableTarget = (target) =>
      target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable);

    // 1. Disable Right-Click Context Menu
    const handleContextMenu = (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      triggerAlert();
    };

    // 2. Prevent Image Dragging
    const handleDragStart = (e) => {
      if (e.target && e.target.tagName === 'IMG') {
        e.preventDefault();
      }
    };

    // 3. Block copy/cut events directly
    const handleCopyOrCut = (e) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
      triggerAlert();
    };

    // 4. Intercept Keyboard Shortcuts (Copy, Cut, Select All, PrintScreen, DevTools, View Source, Print)
    const handleKeyDown = (e) => {
      if (e.key === 'PrintScreen' || e.keyCode === 44) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText('⚠️ Content protected by Emyris BioLifesciences security policy.').catch(() => {});
        }
        triggerAlert();
      }

      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        const isInput = isEditableTarget(e.target);

        if (['c', 'x', 'a'].includes(key) && !isInput) {
          e.preventDefault();
          triggerAlert();
        }
        if (['u', 's', 'p'].includes(key)) {
          e.preventDefault();
          triggerAlert();
        }
      }

      if (e.key === 'F12' || ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(e.key.toLowerCase()))) {
        e.preventDefault();
        triggerAlert();
      }
    };

    // 5. Intercept PrintScreen on KeyUp as well
    const handleKeyUp = (e) => {
      if (e.key === 'PrintScreen' || e.keyCode === 44) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText('⚠️ Content protected by Emyris BioLifesciences security policy.').catch(() => {});
        }
        triggerAlert();
      }
    };

    // 6. Auto-blur privacy shield when window loses focus (Snipping Tool / MS Paint / Alt+Tab)
    const handleWindowBlur = () => setIsBlurred(true);
    const handleWindowFocus = () => setIsBlurred(false);
    const handleVisibilityChange = () => {
      if (document.hidden) setIsBlurred(true);
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('dragstart', handleDragStart);
    document.addEventListener('copy', handleCopyOrCut);
    document.addEventListener('cut', handleCopyOrCut);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('dragstart', handleDragStart);
      document.removeEventListener('copy', handleCopyOrCut);
      document.removeEventListener('cut', handleCopyOrCut);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isAdmin]);

  if (isAdmin) return null;

  const watermarkSvg = encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180">
      <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle"
        transform="rotate(-24 160 90)"
        font-family="Arial, sans-serif" font-size="13" font-weight="700"
        fill="#ffffff" fill-opacity="0.07" stroke="#002345" stroke-opacity="0.06" stroke-width="0.6" letter-spacing="1.5">
        EMYRIS BIOLIFESCIENCES · emyrisbio.com
      </text>
    </svg>`
  );

  return (
    <>
      {/* Subtle diagonal brand watermark overlay */}
      <div
        aria-hidden="true"
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 99990,
          backgroundImage: `url("data:image/svg+xml,${watermarkSvg}")`,
          backgroundRepeat: 'repeat'
        }}
      />

      {/* Privacy blur shield when window loses focus (e.g. Snipping Tool / MS Paint) */}
      {isBlurred && (
        <div
          onClick={() => setIsBlurred(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 999998,
            backdropFilter: 'blur(18px)',
            WebkitBackdropFilter: 'blur(18px)',
            backgroundColor: 'rgba(0, 35, 69, 0.72)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ffffff',
            textAlign: 'center',
            padding: '24px',
            cursor: 'pointer'
          }}
        >
          <div style={{ fontSize: '2.5rem', marginBottom: '12px' }}>🛡️</div>
          <div style={{ fontSize: '1.25rem', fontWeight: '800', marginBottom: '6px' }}>
            Emyris Content Protection Active
          </div>
          <div style={{ fontSize: '0.92rem', color: '#cbd5e1', maxWidth: '420px' }}>
            Screen content is hidden while the window is inactive. Click anywhere inside this window to resume viewing.
          </div>
        </div>
      )}

      {/* Toast alert on blocked copy/shortcut */}
      {showSecurityAlert && (
        <div style={{
          position: 'fixed',
          bottom: '25px',
          left: '50%',
          transform: 'translateX(-50%)',
          backgroundColor: '#002345',
          color: '#ffffff',
          padding: '12px 24px',
          borderRadius: '30px',
          boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
          border: '2px solid #52cbcb',
          zIndex: 999999,
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          fontFamily: "'Outfit', sans-serif",
          fontSize: '0.95rem',
          fontWeight: '600',
          animation: 'fadeInOut 0.3s ease'
        }}>
          <span style={{ fontSize: '1.2rem' }}>🛡️</span>
          <span>Content Protection Active: Copying, screenshots, and printing are disabled.</span>
        </div>
      )}
    </>
  );
}

export default CopyProofShield;
