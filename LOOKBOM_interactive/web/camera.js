export function createCamera(ctx) {
  let current = null;
  let disposed = false;
  const icon = (name, size = 22) => ctx.icon?.(name, size) || '';

  function open({ onCapture, onCancel } = {}) {
    if (disposed) return;
    stop();
    const session = {
      root: null, dialog: null, stream: null, version: 0, ended: false,
      facing: 'user', deviceId: '', busy: false, capturePending: false,
      observer: null, checksQueued: false, cleanups: [], onCapture, onCancel
    };
    current = session;

    function listen(target, type, handler) {
      target.addEventListener(type, handler);
      session.cleanups.push(() => target.removeEventListener(type, handler));
    }

    function releaseStream() {
      session.version++;
      const stream = session.stream;
      session.stream = null;
      stream?.getTracks().forEach(track => { try { track.stop(); } catch {} });
      const video = session.root?.querySelector('video');
      if (video) {
        try { video.pause(); } catch {}
        video.srcObject = null;
      }
    }

    function finish({ notify = false, close = false } = {}) {
      if (session.ended) return;
      session.ended = true;
      releaseStream();
      session.observer?.disconnect();
      session.cleanups.splice(0).forEach(cleanup => cleanup());
      if (current === session) current = null;
      if (close && session.root?.isConnected && session.dialog?.open && session.dialog.contains(session.root)) {
        if (ctx.closeModal) ctx.closeModal(); else session.dialog.close();
      }
      if (notify) {
        try { session.onCancel?.(); } catch {}
      }
    }
    session.finish = finish;

    function refs() {
      const root = session.root;
      return root ? {
        video: root.querySelector('video'), placeholder: root.querySelector('[data-camera-placeholder]'),
        start: root.querySelector('[data-camera-start]'), capture: root.querySelector('[data-camera-capture]'),
        flip: root.querySelector('[data-camera-flip]'), off: root.querySelector('[data-camera-off]'),
        status: root.querySelector('[data-camera-status]'), badge: root.querySelector('[data-camera-live]')
      } : {};
    }

    function update(message, error = false) {
      if (session.ended || !session.root) return;
      const ui = refs();
      const live = Boolean(session.stream);
      const ready = live && ui.video.videoWidth > 0 && ui.video.videoHeight > 0 && ui.video.readyState >= 2;
      ui.video.hidden = !live;
      ui.video.classList.toggle('lb-camera-mirror', session.facing === 'user');
      ui.placeholder.hidden = live;
      ui.badge.hidden = !ready;
      ui.start.disabled = session.busy;
      ui.start.textContent = session.busy ? '카메라 연결 중…' : '카메라 켜기';
      ui.capture.disabled = !ready || session.busy || session.capturePending;
      ui.capture.innerHTML = `${icon('camera', 23)}${session.capturePending ? '사진 준비 중…' : '촬영하기'}`;
      ui.flip.disabled = !live || session.busy || session.capturePending;
      ui.flip.setAttribute('aria-label', session.facing === 'user' ? '후면 카메라로 전환' : '전면 카메라로 전환');
      ui.flip.title = ui.flip.getAttribute('aria-label');
      ui.off.disabled = !live || session.capturePending;
      if (message !== undefined) ui.status.textContent = message;
      ui.status.classList.toggle('lb-camera-error', error);
      session.root.setAttribute('aria-busy', String(session.busy || session.capturePending));
    }

    function errorMessage(error) {
      if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError' || error?.name === 'SecurityError') {
        return '카메라 권한이 허용되지 않았어요. 브라우저의 사이트 설정에서 카메라를 허용한 뒤 다시 눌러 주세요.';
      }
      if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') return '사용할 수 있는 카메라를 찾지 못했어요. 카메라가 연결된 기기에서 열어 주세요.';
      if (error?.name === 'NotReadableError' || error?.name === 'TrackStartError') return '카메라를 시작하지 못했어요. 다른 앱의 카메라 사용을 종료한 뒤 다시 눌러 주세요.';
      if (error?.name === 'OverconstrainedError') return '요청한 카메라를 사용할 수 없어요. 다른 카메라나 기기에서 다시 시도해 주세요.';
      if (error?.name === 'AbortError') return '카메라 연결이 중단됐어요. 카메라 켜기를 다시 눌러 주세요.';
      return '카메라를 연결하지 못했어요. HTTPS 주소와 브라우저 카메라 지원 여부를 확인해 주세요.';
    }

    async function start(facing = session.facing) {
      if (session.ended || session.busy || session.capturePending) return;
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        update('이 환경에서는 카메라를 사용할 수 없어요. HTTPS 주소를 지원하는 최신 브라우저에서 열어 주세요.', true);
        return;
      }
      const previousDevice = session.deviceId;
      const previousFacing = session.facing;
      releaseStream();
      const version = session.version;
      session.busy = true;
      update('카메라 접근을 허용하면 실제 내 모습을 볼 수 있어요.');
      let nextStream;
      try {
        nextStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } }
        });
        if (session.ended || session.version !== version || current !== session || document.visibilityState === 'hidden' || !session.root?.isConnected || !session.dialog?.open) {
          nextStream.getTracks().forEach(track => track.stop());
          return;
        }
        const track = nextStream.getVideoTracks()[0];
        if (!track) throw new Error('No video track');
        const settings = track.getSettings?.() || {};
        const sameDevice = previousDevice && settings.deviceId === previousDevice;
        session.facing = ['user', 'environment'].includes(settings.facingMode) ? settings.facingMode : sameDevice ? previousFacing : facing;
        session.deviceId = settings.deviceId || '';
        session.stream = nextStream;
        const { video } = refs();
        video.srcObject = nextStream;
        video.muted = true;
        video.playsInline = true;
        session.busy = false;
        update(sameDevice && facing !== previousFacing ? '이 기기에서 다른 카메라를 찾지 못했어요. 사용 가능한 카메라로 연결했어요.' : '화면에 머리 전체가 보이도록 한 뒤 촬영해 주세요.');
        listen(track, 'ended', () => {
          if (!session.ended && session.stream === nextStream) {
            releaseStream();
            session.busy = false;
            update('카메라 연결이 끝났어요. 다시 켤 수 있어요.');
          }
        });
        await video.play();
        if (!session.ended && session.version === version) update();
      } catch (error) {
        if (nextStream && nextStream !== session.stream) nextStream.getTracks().forEach(track => track.stop());
        if (session.ended || session.version !== version || current !== session) return;
        releaseStream();
        session.busy = false;
        update(errorMessage(error), true);
      } finally {
        if (!session.ended && session.version === version) {
          session.busy = false;
          update();
        }
      }
    }

    async function capture() {
      if (session.ended || session.busy || session.capturePending || !session.stream) return;
      const { video } = refs();
      if (!video.videoWidth || !video.videoHeight || video.readyState < 2) return;
      const version = session.version;
      const canvas = document.createElement('canvas');
      session.capturePending = true;
      update('사진을 준비하고 있어요.');
      try {
        const scale = Math.min(1, 1536 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const drawing = canvas.getContext('2d', { alpha: false });
        if (!drawing) throw new Error('Canvas unavailable');
        // Capture the full, unmirrored source frame. The CSS mirror affects preview only.
        drawing.drawImage(video, 0, 0, video.videoWidth, video.videoHeight, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.9));
        if (session.ended || session.version !== version || current !== session) return;
        if (!blob?.size) throw new Error('No captured image');
        const file = new File([blob], `lookbom-camera-${Date.now()}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
        const callback = session.onCapture;
        finish({ close: true });
        try { await callback?.(file); }
        catch { ctx.toast?.('촬영한 사진을 이어서 처리하지 못했어요. 다시 시도해 주세요.'); }
      } catch {
        if (!session.ended && session.version === version) {
          session.capturePending = false;
          update('사진을 저장하지 못했어요. 촬영하기를 다시 눌러 주세요.', true);
        }
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        if (!session.ended && session.version === version) {
          session.capturePending = false;
          update();
        }
      }
    }

    function checkOwnership() {
      if (session.ended || session.checksQueued) return;
      session.checksQueued = true;
      queueMicrotask(() => {
        session.checksQueued = false;
        // close -> showModal during another render must not be mistaken for a final close.
        if (!session.ended && (!session.root?.isConnected || !session.dialog?.open || !session.dialog.contains(session.root))) finish({ notify: true });
      });
    }

    ctx.openModal(`<section class="lb-camera" data-camera-root aria-label="라이브 카메라 촬영">
      <header class="lb-camera-heading"><span>LOOKBOM CAMERA</span><h2>지금 내 모습을 담아보세요.</h2><p>라이브 촬영 · AI 결과는 촬영 후 생성</p></header>
      <div class="lb-camera-frame">
        <video autoplay muted playsinline hidden aria-label="실시간 카메라 미리보기"></video>
        <div class="lb-camera-placeholder" data-camera-placeholder>
          <span class="lb-camera-intro-icon">${icon('camera', 38)}</span><h3>사진을 고르는 대신,<br>지금 촬영해 볼까요?</h3>
          <p>카메라를 켜면 실제 내 모습을 볼 수 있어요.<br>촬영 전까지 사진을 AI에 보내지 않아요.</p>
          <button type="button" class="btn btn-lilac" data-camera-start>카메라 켜기</button>
        </div>
        <span class="lb-camera-live" data-camera-live hidden>라이브</span>
      </div>
      <p class="lb-camera-status" data-camera-status role="status" aria-live="polite">카메라 켜기를 누르면 브라우저에서 권한을 요청해요.</p>
      <div class="lb-camera-controls">
        <button type="button" class="lb-camera-small" data-camera-flip aria-label="후면 카메라로 전환" title="후면 카메라로 전환" disabled>${icon('refresh', 21)}<span>전환</span></button>
        <button type="button" class="btn btn-primary lb-camera-capture" data-camera-capture disabled>${icon('camera', 23)}촬영하기</button>
        <button type="button" class="lb-camera-small" data-camera-off disabled>${icon('close', 20)}<span>끄기</span></button>
      </div>
      <div class="lb-camera-footer"><span>전면 미리보기만 거울 모드로 보여요.<br>촬영 사진은 원본 방향과 전체 비율을 유지해요.</span><button type="button" data-camera-cancel>취소</button></div>
    </section>`, {
      onMount(host) {
        const root = host.querySelector('[data-camera-root]');
        if (!root || session.ended || current !== session) return;
        session.root = root;
        session.dialog = root.closest('dialog');
        if (!session.dialog) { finish(); return; }
        const ui = refs();
        listen(ui.start, 'click', () => { void start('user'); });
        listen(ui.flip, 'click', () => { void start(session.facing === 'user' ? 'environment' : 'user'); });
        listen(ui.capture, 'click', () => { void capture(); });
        listen(ui.off, 'click', () => { releaseStream(); session.busy = false; update('카메라를 껐어요. 다시 켤 수 있어요.'); });
        listen(root.querySelector('[data-camera-cancel]'), 'click', () => finish({ notify: true, close: true }));
        listen(ui.video, 'loadedmetadata', () => update());
        listen(ui.video, 'canplay', () => update());
        listen(session.dialog, 'close', checkOwnership);
        listen(document, 'visibilitychange', () => { if (document.visibilityState === 'hidden') finish({ notify: true, close: true }); });
        listen(window, 'pagehide', () => finish({ notify: true }));
        session.observer = new MutationObserver(checkOwnership);
        session.observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
          update('이 환경에서는 카메라를 사용할 수 없어요. HTTPS 주소를 지원하는 최신 브라우저에서 열어 주세요.', true);
          ui.start.disabled = true;
        } else update();
      }
    });
  }

  function stop() { current?.finish({ close: true }); }
  function dispose() { if (disposed) return; stop(); disposed = true; }
  return { open, stop, dispose };
}
