export function LightningBar({ busy = false }: { busy?: boolean }) {
  return (
    <div className="relative h-1 w-full overflow-hidden bg-[#0d0d13]">
      <div
        className={`absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-[#f43f68] to-transparent ${busy ? 'animate-[lightning_1.2s_ease-in-out_infinite]' : 'animate-[lightning_3s_ease-in-out_infinite]'}`}
      />
      <style>{`
        @keyframes lightning {
          0% { transform: translateX(-100%); opacity: 0; }
          10% { opacity: 1; }
          50% { opacity: .8; }
          90% { opacity: 1; }
          100% { transform: translateX(400%); opacity: 0; }
        }
      `}</style>
    </div>
  );
}
