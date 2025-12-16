import Hero from "@/components/ui/neural-network-hero";
import RfpApp from "@/components/RfpApp";

export default function App() {
  return (
    <div className="w-screen h-screen flex flex-col relative overflow-hidden">
      {/* Background Layer */}
      <div className="absolute inset-0 z-0">
        <Hero
          title=""
          description=""
          badgeText=""
          badgeLabel=""
          ctaButtons={[]}
          microDetails={[]}
        />
      </div>

      {/* Application Layer */}
      <RfpApp />
    </div>
  );
}
