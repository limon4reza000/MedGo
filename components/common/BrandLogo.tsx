import React from "react";

interface BrandLogoProps {
  name: string;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ name, className = "w-4 h-4" }) => {
  const normalized = name.toLowerCase();

  // 1. Square Pharmaceuticals (Official Logo)
  if (normalized.includes("square")) {
    return (
      <img
        src="/brands/square.png"
        alt="Square"
        className={`${className} object-contain`}
      />
    );
  }

  // 2. Beximco Pharma (Official Logo)
  if (normalized.includes("beximco")) {
    return (
      <img
        src="/brands/beximco.png"
        alt="Beximco"
        className={`${className} object-contain`}
      />
    );
  }

  // 3. Incepta Pharma (Official Blue Ring & Wordmark Logo)
  if (normalized.includes("incepta")) {
    return (
      <img
        src="/brands/incepta.png"
        alt="Incepta"
        className={`${className} object-contain`}
      />
    );
  }

  // 4. Renata Limited (Official Logo)
  if (normalized.includes("renata")) {
    return (
      <img
        src="/brands/renata.png"
        alt="Renata"
        className={`${className} object-contain`}
      />
    );
  }

  // 5. ACI Limited (Official Green Circular Logo)
  if (normalized.includes("aci")) {
    return (
      <img
        src="/brands/aci.png"
        alt="ACI"
        className={`${className} object-contain rounded-full`}
      />
    );
  }

  // 6. Eskayef / SK+F (Official Logo)
  if (normalized.includes("eskayef") || normalized.includes("sk+f") || normalized.includes("skf")) {
    return (
      <img
        src="/brands/eskayef.png"
        alt="Eskayef"
        className={`${className} object-contain`}
      />
    );
  }

  // 7. The ACME Laboratories (Official Logo)
  if (normalized.includes("acme")) {
    return (
      <img
        src="/brands/acme.png"
        alt="ACME"
        className={`${className} object-contain`}
      />
    );
  }

  // 8. Healthcare Pharmaceuticals (Official Logo)
  if (normalized.includes("healthcare")) {
    return (
      <img
        src="/brands/healthcare.png"
        alt="Healthcare"
        className={`${className} object-contain`}
      />
    );
  }

  // 9. Popular Pharmaceuticals (Official Logo)
  if (normalized.includes("popular")) {
    return (
      <img
        src="/brands/popular.png"
        alt="Popular"
        className={`${className} object-contain`}
      />
    );
  }

  // 10. Aristopharma (Official Logo)
  if (normalized.includes("aristopharma")) {
    return (
      <img
        src="/brands/aristopharma.png"
        alt="Aristopharma"
        className={`${className} object-contain`}
      />
    );
  }

  // 11. Opsonin Pharma (Official Logo)
  if (normalized.includes("opsonin")) {
    return (
      <img
        src="/brands/opsonin.png"
        alt="Opsonin"
        className={`${className} object-contain`}
      />
    );
  }

  // 12. Radiant Pharma (Official Logo)
  if (normalized.includes("radiant")) {
    return (
      <img
        src="/brands/radiant.png"
        alt="Radiant"
        className={`${className} object-contain`}
      />
    );
  }

  // 13. Beacon Pharma (Official Logo)
  if (normalized.includes("beacon")) {
    return (
      <img
        src="/brands/beacon.png"
        alt="Beacon"
        className={`${className} object-contain`}
      />
    );
  }

  // 14. Ibn Sina (Official Logo)
  if (normalized.includes("ibn sina")) {
    return (
      <img
        src="/brands/ibnsina.png"
        alt="Ibn Sina"
        className={`${className} object-contain`}
      />
    );
  }

  // 15. Drug International (Official Logo)
  if (normalized.includes("drug int")) {
    return (
      <img
        src="/brands/drugint.png"
        alt="Drug International"
        className={`${className} object-contain`}
      />
    );
  }

  // 16. Orion Pharma (Official Logo)
  if (normalized.includes("orion")) {
    return (
      <img
        src="/brands/orion.png"
        alt="Orion"
        className={`${className} object-contain`}
      />
    );
  }

  // 17. Delta Pharma (Official Logo)
  if (normalized.includes("delta")) {
    return (
      <img
        src="/brands/delta.gif"
        alt="Delta"
        className={`${className} object-contain`}
      />
    );
  }

  // 18. General Pharma (Official Logo)
  if (normalized.includes("general")) {
    return (
      <img
        src="/brands/general.png"
        alt="General"
        className={`${className} object-contain`}
      />
    );
  }

  // 19. UniMed UniHealth (Official Logo)
  if (normalized.includes("unimed")) {
    return (
      <img
        src="/brands/unimed.png"
        alt="UniMed UniHealth"
        className={`${className} object-contain`}
      />
    );
  }

  // 20. Globe Pharma (Official Logo)
  if (normalized.includes("globe")) {
    return (
      <img
        src="/brands/globe.png"
        alt="Globe"
        className={`${className} object-contain`}
      />
    );
  }

  // Default Medical Brand Badge
  return (
    <div className={`${className} rounded-full bg-[#16A765]/15 flex items-center justify-center text-[#16A765] font-black text-[9px]`}>
      {name.slice(0, 2).toUpperCase()}
    </div>
  );
};
