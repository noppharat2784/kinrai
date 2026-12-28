import React, { useState } from 'react';
import { UtensilsCrossed } from 'lucide-react';
import kapraoImg from '../assets/images/dish_kaprao_chicken_1797220802676.jpg';
import garlicChickenImg from '../assets/images/dish_garlic_chicken_1797220801467.jpg';
import tomYumImg from '../assets/images/dish_tomyum_fried_rice_1797220801938.jpg';
import chickenRiceImg from '../assets/images/dish_hainanese_chicken_rice_1797220800989.jpg';
import boatNoodlesImg from '../assets/images/dish_thai_boat_noodles_1797220802603.jpg';

interface FoodVisualThumbProps {
  menuName: string;
  className?: string;
  roundedClassName?: string;
}

function resolveDishImage(menuName: string): string | null {
  const normalized = menuName.toLowerCase();
  if (normalized.includes('กะเพรา')) return kapraoImg;
  if (normalized.includes('กระเทียม')) return garlicChickenImg;
  if (normalized.includes('ต้มยำ')) return tomYumImg;
  if (normalized.includes('ข้าวมันไก่')) return chickenRiceImg;
  if (normalized.includes('ก๋วยเตี๋ยว')) return boatNoodlesImg;
  return null;
}

export default function FoodVisualThumb({
  menuName,
  className = 'w-20 h-20',
  roundedClassName = 'rounded-xl',
}: FoodVisualThumbProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const photoSrc = resolveDishImage(menuName);

  if (photoSrc && !imgFailed) {
    return (
      <div className={`${className} ${roundedClassName} overflow-hidden bg-[#F1F5F9] shrink-0`}>
        <img
          src={photoSrc}
          alt={menuName}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${className} ${roundedClassName} bg-[#F1F5F9] border border-slate-200 text-[#475569] flex flex-col items-center justify-center shrink-0 select-none px-3`}
      aria-label={menuName}
    >
      <UtensilsCrossed className="w-7 h-7 text-[#F97316]" />
    </div>
  );
}
