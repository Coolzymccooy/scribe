import React, { useEffect, useRef } from "react";

export const NeuralVisualizer: React.FC<{ analyser: AnalyserNode | null }> = ({ analyser }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!analyser || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      const baseRadius = 40;

      ctx.lineWidth = 2;
      ctx.lineCap = "round";

      for (let i = 0;i < 64;i++) {
        const angle = (i / 64) * Math.PI * 2;
        const frequencyValue = dataArray[i] / 255;
        const radius = baseRadius + frequencyValue * 70;

        // No custom palette: keep it simple
        ctx.strokeStyle = getComputedStyle(canvas).getPropertyValue('--accent').trim() || '#087c85';

        ctx.beginPath();
        ctx.moveTo(centerX + Math.cos(angle) * baseRadius, centerY + Math.sin(angle) * baseRadius);
        ctx.lineTo(centerX + Math.cos(angle) * radius, centerY + Math.sin(angle) * radius);
        ctx.stroke();
      }
    };

    draw();
  }, [analyser]);

  return <canvas ref={canvasRef} width={260} height={260} className="w-[180px] h-[180px] md:w-[260px] md:h-[260px]" />;
};
