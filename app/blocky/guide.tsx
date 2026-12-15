"use client";
import { useEffect, useRef, useState } from "react";
import styles from "./blocky.module.css";
export default function Guide() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    function open(event: MessageEvent) {
      if (event.origin !== location.origin || event.data !== 'robocode:guide') return;
      setLoaded(true);
      dialog.current?.showModal();
    }
    window.addEventListener('message', open);
    return () => window.removeEventListener('message', open);
  }, []);
  return (
    <>
      <dialog
        className={styles.guide}
        ref={dialog}
        aria-label="Hướng dẫn thiết bị VEX GO"
      >
        <div>
          <b>RoboCode · VEX GO</b>
          <button onClick={() => dialog.current?.close()}>
            Quay lại lập trình ×
          </button>
        </div>
        {loaded && (
          <iframe src="/electronics?guide=1" title="Thí nghiệm thiết bị" />
        )}
      </dialog>
    </>
  );
}
