import { CustomerDesignCardItem, CustomerRecord } from '../types/erp';
import { UPVCFrame, UPVCProject, CouplingConnection } from '../types/upvc';
import { DEFAULT_PRICING_CONFIG, recalculateFramePockets } from '../utils/upvcCalculations';

export const EVA_SAMPLE_CUSTOMER: CustomerRecord = {
  id: 'CUST-EVA-001',
  name: 'Mr BD JHA',
  phone: '+91 9212244464',
  email: 'sonu42315@gmail.com',
  siteAddress: 'SEC-5 P-14 F-A19',
  brand: 'Duron',
  totalProjects: 1,
  totalSpent: 242976.35,
  status: 'active',
  city: 'New Delhi',
  createdDate: '2026-08-08',
};

export const EVA_SAMPLE_META = {
  quoteNo: 'SHR-QT-00000062',
  projectRef: 'SEC-5 P-14 F-A19',
  quoteDate: '08-08-2026',
  clientName: 'Mr BD JHA',
  companyName: 'Shri Balaji Traders',
  addressLine1: 'K-39,Rajapuri Main Road, New Delhi',
  addressLine2: 'West Delhi,110059,Delhi (IN),India',
  phone: '+91 9212244464',
  email: 'sonu42315@gmail.com',
  website: '',
  gstin: '07BGOPS6824B2Z5',
  bankAccountName: 'Shri Balaji Traders',
  bankName: 'HDFC BANK',
  bankAccountNo: '50200105544401',
  bankIfsc: 'HDFC0004334',
  bankBranch: 'RAJAPURI',
  transportCost: 1000,
  loadingCost: 1000,
  gstPercent: 18,
};

/**
 * Builds the exact 11 windows from the EvA WinOptimize Report PDF
 */
export function getEvaPdfSampleDesigns(): CustomerDesignCardItem[] {
  // Helper to create basic frame
  const createItem = (
    tag: string,
    width: number,
    height: number,
    seriesName: string,
    glass: string,
    sqFt: number,
    ratePerSqFt: number,
    unitPrice: number,
    weightKg: number,
    frames: UPVCFrame[],
    couplings: CouplingConnection[] = [],
    hasFan = false,
    meshType = 'SS FLYMESH',
    location = '-'
  ): CustomerDesignCardItem => {
    const projectData: UPVCProject = {
      id: `proj_eva_${tag}`,
      name: `${tag} Window`,
      clientName: 'Mr BD JHA',
      referenceNo: tag,
      date: '2026-08-08',
      frames,
      couplings,
      pricingConfig: DEFAULT_PRICING_CONFIG,
    };

    return {
      id: `des-eva-${tag.toLowerCase()}`,
      tag,
      type: frames.length > 1 ? 'Combination' : seriesName.includes('SLIDING') ? 'Sliding' : 'Casement',
      location,
      width,
      height,
      seriesName,
      designName: seriesName,
      glassName: glass,
      quantity: 1,
      unitPrice,
      totalPrice: unitPrice,
      projectData,
      glassType: glass.includes('8 MM') ? 'clear_8mm' : glass.includes('FROSTED') ? 'frosted' : 'clear_6mm',
      profileColor: 'white',
      floorDistance: 900,
      note: `Sq.Ft: ${sqFt} | Rate: ₹${ratePerSqFt} | Weight: ${weightKg}kg | Mesh: ${meshType}`,
    };
  };

  // W1: 829 x 1146 (Top fixed/transom + 2-track sliding bay)
  const fW1: UPVCFrame = {
    id: 'f-eva-w1',
    name: 'W1',
    x: 0,
    y: 0,
    width: 829,
    height: 1146,
    series: 'sliding_62',
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    mullions: [
      { id: 'm-w1-h', orientation: 'horizontal', position: 360 },
      { id: 'm-w1-v', orientation: 'vertical', position: 415 },
    ],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW1.pockets = recalculateFramePockets(fW1).map((pkt, idx) => ({
    ...pkt,
    sashType: idx < 2 ? 'fixed' : idx === 2 ? 'slider_arrow_right' : 'slider_arrow_left',
    glassType: 'clear_6mm',
  }));

  // W2: 3264 x 2057 (3-Track Large Slider with Fixed/Casement flanks)
  const fW2_1: UPVCFrame = {
    id: 'f-eva-w2-1',
    name: 'W2-Left',
    x: 0,
    y: 0,
    width: 490,
    height: 2057,
    series: 'casement_60',
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    mullions: [],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW2_1.pockets = recalculateFramePockets(fW2_1).map((p) => ({ ...p, sashType: 'fixed', glassType: 'clear_8mm' }));

  const fW2_2: UPVCFrame = {
    id: 'f-eva-w2-2',
    name: 'W2-Center',
    x: 492,
    y: 0,
    width: 2284,
    height: 2057,
    series: 'sliding_88',
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    mullions: [{ id: 'm-w2-v', orientation: 'vertical', position: 1142 }],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW2_2.pockets = recalculateFramePockets(fW2_2).map((p, idx) => ({
    ...p,
    sashType: idx === 0 ? 'slider_arrow_right' : 'slider_arrow_left',
    hasMesh: true,
    glassType: 'clear_8mm',
  }));

  const fW2_3: UPVCFrame = {
    id: 'f-eva-w2-3',
    name: 'W2-Right',
    x: 2778,
    y: 0,
    width: 490,
    height: 2057,
    series: 'casement_60',
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    mullions: [],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW2_3.pockets = recalculateFramePockets(fW2_3).map((p) => ({ ...p, sashType: 'fixed', glassType: 'clear_8mm' }));

  const coupW2: CouplingConnection[] = [
    {
      id: 'c-w2-1',
      sourceFrameId: 'f-eva-w2-1',
      targetFrameId: 'f-eva-w2-2',
      direction: 'horizontal',
      couplerType: 'flat_2mm',
      gap: 2,
      couplerWidth: 2,
      alignment: 'top',
    },
    {
      id: 'c-w2-2',
      sourceFrameId: 'f-eva-w2-2',
      targetFrameId: 'f-eva-w2-3',
      direction: 'horizontal',
      couplerType: 'flat_2mm',
      gap: 2,
      couplerWidth: 2,
      alignment: 'top',
    },
  ];

  // W3: 1981 x 1740 (Slider 1549mm + Casement flank 432mm)
  const fW3_1: UPVCFrame = {
    id: 'f-eva-w3-1',
    name: 'W3-Slider',
    x: 0,
    y: 0,
    width: 1549,
    height: 1740,
    series: 'sliding_88',
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    mullions: [{ id: 'm-w3-v', orientation: 'vertical', position: 775 }],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW3_1.pockets = recalculateFramePockets(fW3_1).map((p, idx) => ({
    ...p,
    sashType: idx === 0 ? 'slider_arrow_right' : 'slider_arrow_left',
    hasMesh: true,
    glassType: 'clear_8mm',
  }));

  const fW3_2: UPVCFrame = {
    id: 'f-eva-w3-2',
    name: 'W3-Casement',
    x: 1551,
    y: 0,
    width: 430,
    height: 1740,
    series: 'casement_60',
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    mullions: [],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW3_2.pockets = recalculateFramePockets(fW3_2).map((p) => ({ ...p, sashType: 'casement_right', glassType: 'clear_8mm' }));

  const coupW3: CouplingConnection[] = [
    {
      id: 'c-w3-1',
      sourceFrameId: 'f-eva-w3-1',
      targetFrameId: 'f-eva-w3-2',
      direction: 'horizontal',
      couplerType: 'flat_2mm',
      gap: 2,
      couplerWidth: 2,
      alignment: 'top',
    },
  ];

  // W4: 635 x 464 (Ventilator with circular FAN hole)
  const fW4: UPVCFrame = {
    id: 'f-eva-w4',
    name: 'W4',
    x: 0,
    y: 0,
    width: 635,
    height: 464,
    series: 'casement_60',
    frameProfileWidth: 42,
    mullionProfileWidth: 42,
    sashProfileWidth: 42,
    color: 'white',
    mullions: [],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW4.pockets = recalculateFramePockets(fW4).map((p) => ({
    ...p,
    sashType: 'fan_provision',
    customLabel: 'FAN',
    hasFanCutout: true,
    fanCutoutDiameter: 220,
    glassType: 'frosted',
  }));

  // W5: 3261 x 2375 (3-Track Door Slider, 2 bays)
  const fW5: UPVCFrame = {
    id: 'f-eva-w5',
    name: 'W5',
    x: 0,
    y: 0,
    width: 3261,
    height: 2375,
    series: 'sliding_88',
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    mullions: [{ id: 'm-w5-v', orientation: 'vertical', position: 1631 }],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW5.pockets = recalculateFramePockets(fW5).map((p, idx) => ({
    ...p,
    sashType: idx === 0 ? 'slider_arrow_right' : 'slider_arrow_left',
    hasMesh: true,
    glassType: 'clear_6mm',
  }));

  // W6: 6858 x 1715 (Giant 3-Frame Combination Slider: Left 1448 + Center 3607 + Right 1803)
  const fW6_1: UPVCFrame = {
    id: 'f-eva-w6-1',
    name: 'W6-Left',
    x: 0,
    y: 0,
    width: 1448,
    height: 1715,
    series: 'sliding_88',
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    mullions: [{ id: 'm-w6-1', orientation: 'vertical', position: 724 }],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW6_1.pockets = recalculateFramePockets(fW6_1).map((p, idx) => ({
    ...p,
    sashType: idx === 0 ? 'slider_arrow_right' : 'slider_arrow_left',
    glassType: 'clear_8mm',
  }));

  const fW6_2: UPVCFrame = {
    id: 'f-eva-w6-2',
    name: 'W6-Center',
    x: 1450,
    y: 0,
    width: 3607,
    height: 1715,
    series: 'sliding_88',
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    mullions: [{ id: 'm-w6-2', orientation: 'vertical', position: 1804 }],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW6_2.pockets = recalculateFramePockets(fW6_2).map((p, idx) => ({
    ...p,
    sashType: idx === 0 ? 'slider_arrow_right' : 'slider_arrow_left',
    hasMesh: true,
    glassType: 'clear_8mm',
  }));

  const fW6_3: UPVCFrame = {
    id: 'f-eva-w6-3',
    name: 'W6-Right',
    x: 5059,
    y: 0,
    width: 1799,
    height: 1715,
    series: 'sliding_88',
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    mullions: [{ id: 'm-w6-3', orientation: 'vertical', position: 900 }],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW6_3.pockets = recalculateFramePockets(fW6_3).map((p, idx) => ({
    ...p,
    sashType: idx === 0 ? 'slider_arrow_right' : 'slider_arrow_left',
    glassType: 'clear_8mm',
  }));

  const coupW6: CouplingConnection[] = [
    {
      id: 'c-w6-1',
      sourceFrameId: 'f-eva-w6-1',
      targetFrameId: 'f-eva-w6-2',
      direction: 'horizontal',
      couplerType: 'flat_2mm',
      gap: 2,
      couplerWidth: 2,
      alignment: 'top',
    },
    {
      id: 'c-w6-2',
      sourceFrameId: 'f-eva-w6-2',
      targetFrameId: 'f-eva-w6-3',
      direction: 'horizontal',
      couplerType: 'flat_2mm',
      gap: 2,
      couplerWidth: 2,
      alignment: 'top',
    },
  ];

  // W7: 3658 x 1461 (3-Bay Casement + Fixed Center)
  const fW7: UPVCFrame = {
    id: 'f-eva-w7',
    name: 'W7',
    x: 0,
    y: 0,
    width: 3658,
    height: 1461,
    series: 'casement_60',
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    mullions: [
      { id: 'm-w7-1', orientation: 'vertical', position: 762 },
      { id: 'm-w7-2', orientation: 'vertical', position: 3200 },
    ],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW7.pockets = recalculateFramePockets(fW7).map((p, idx) => ({
    ...p,
    sashType: idx === 0 ? 'casement_left' : idx === 1 ? 'fixed' : 'casement_right',
    glassType: 'tint_grey',
  }));

  // W8: 508 x 572 (Ventilator with circular FAN hole)
  const fW8: UPVCFrame = {
    id: 'f-eva-w8',
    name: 'W8',
    x: 0,
    y: 0,
    width: 508,
    height: 572,
    series: 'casement_60',
    frameProfileWidth: 42,
    mullionProfileWidth: 42,
    sashProfileWidth: 42,
    color: 'white',
    mullions: [],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW8.pockets = recalculateFramePockets(fW8).map((p) => ({
    ...p,
    sashType: 'fan_provision',
    customLabel: 'FAN',
    hasFanCutout: true,
    fanCutoutDiameter: 200,
    glassType: 'frosted',
  }));

  // W9: 483 x 546 (Ventilator with circular FAN hole)
  const fW9: UPVCFrame = {
    id: 'f-eva-w9',
    name: 'W9',
    x: 0,
    y: 0,
    width: 483,
    height: 546,
    series: 'casement_60',
    frameProfileWidth: 42,
    mullionProfileWidth: 42,
    sashProfileWidth: 42,
    color: 'white',
    mullions: [],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW9.pockets = recalculateFramePockets(fW9).map((p) => ({
    ...p,
    sashType: 'fan_provision',
    customLabel: 'FAN',
    hasFanCutout: true,
    fanCutoutDiameter: 200,
    glassType: 'frosted',
  }));

  // W10: 406 x 533 (Ventilator with circular FAN hole)
  const fW10: UPVCFrame = {
    id: 'f-eva-w10',
    name: 'W10',
    x: 0,
    y: 0,
    width: 406,
    height: 533,
    series: 'casement_60',
    frameProfileWidth: 42,
    mullionProfileWidth: 42,
    sashProfileWidth: 42,
    color: 'white',
    mullions: [],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW10.pockets = recalculateFramePockets(fW10).map((p) => ({
    ...p,
    sashType: 'fan_provision',
    customLabel: 'FAN',
    hasFanCutout: true,
    fanCutoutDiameter: 180,
    glassType: 'frosted',
  }));

  // W11: 3404 x 1499 (Left 432 Casement + Center 2083 Slider + Right 889 Casement)
  const fW11_1: UPVCFrame = {
    id: 'f-eva-w11-1',
    name: 'W11-Left',
    x: 0,
    y: 0,
    width: 432,
    height: 1499,
    series: 'casement_60',
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    mullions: [],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW11_1.pockets = recalculateFramePockets(fW11_1).map((p) => ({ ...p, sashType: 'casement_left', glassType: 'tint_grey' }));

  const fW11_2: UPVCFrame = {
    id: 'f-eva-w11-2',
    name: 'W11-Center',
    x: 434,
    y: 0,
    width: 2081,
    height: 1499,
    series: 'sliding_88',
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    mullions: [{ id: 'm-w11-v', orientation: 'vertical', position: 1041 }],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW11_2.pockets = recalculateFramePockets(fW11_2).map((p, idx) => ({
    ...p,
    sashType: idx === 0 ? 'slider_arrow_right' : 'slider_arrow_left',
    hasMesh: true,
    glassType: 'tint_grey',
  }));

  const fW11_3: UPVCFrame = {
    id: 'f-eva-w11-3',
    name: 'W11-Right',
    x: 2517,
    y: 0,
    width: 887,
    height: 1499,
    series: 'casement_60',
    frameProfileWidth: 60,
    mullionProfileWidth: 60,
    sashProfileWidth: 60,
    color: 'white',
    mullions: [],
    pockets: [],
    reinforcement: 'steel_1.5mm',
    drainageCaps: true,
  };
  fW11_3.pockets = recalculateFramePockets(fW11_3).map((p) => ({ ...p, sashType: 'casement_right', glassType: 'tint_grey' }));

  const coupW11: CouplingConnection[] = [
    {
      id: 'c-w11-1',
      sourceFrameId: 'f-eva-w11-1',
      targetFrameId: 'f-eva-w11-2',
      direction: 'horizontal',
      couplerType: 'flat_2mm',
      gap: 2,
      couplerWidth: 2,
      alignment: 'top',
    },
    {
      id: 'c-w11-2',
      sourceFrameId: 'f-eva-w11-2',
      targetFrameId: 'f-eva-w11-3',
      direction: 'horizontal',
      couplerType: 'flat_2mm',
      gap: 2,
      couplerWidth: 2,
      alignment: 'top',
    },
  ];

  return [
    createItem('W1', 829, 1146, 'DURON 60MM CASEMENT SERIES , DURON 60MM SLIDING SERIES', '(1,2,3,4) 6 MM CLEAR TOUGHNED GLASS', 10.226, 693.91, 7095.81, 37.68, [fW1]),
    createItem('W2', 3264, 2057, 'DURON 60MM SLIDING SERIES , DURON 60MM CASEMENT SERIES', '(1,2,3,4) 8 MM CLEAR TOUGHENED GLASS', 72.269, 437.79, 31639.09, 203.204, [fW2_1, fW2_2, fW2_3], coupW2),
    createItem('W3', 1981, 1740, 'DURON 60MM CASEMENT SERIES , DURON 60MM SLIDING SERIES', '(1,2,3) 8 MM CLEAR TOUGHENED GLASS', 35.683, 552.03, 19697.78, 117.123, [fW3_1, fW3_2], coupW3),
    createItem('W4', 635, 464, 'DURON 42MM CASEMENT SERIES', '(1) 5 MM FROSTED TOUGHENED GLASS', 3.175, 395.4, 1255.56, 5.912, [fW4], [], true, 'No'),
    createItem('W5', 3261, 2375, 'DURON 60MM SLIDING SERIES', '(1,2) 6 MM CLEAR TOUGHNED GLASS', 83.367, 417.09, 34771.87, 204.764, [fW5]),
    createItem('W6', 6858, 1715, 'DURON 60MM SLIDING SERIES', '(1,2,3,4,5,6) 8 MM CLEAR TOUGHENED GLASS', 126.595, 487.96, 61772.89, 393.361, [fW6_1, fW6_2, fW6_3], coupW6),
    createItem('W7', 3658, 1461, 'DURON 60MM CASEMENT SERIES', '(1,2,3) 5 MM BLACK GLASS', 57.523, 344.48, 19815.73, 105.276, [fW7]),
    createItem('W8', 508, 572, 'DURON 42MM CASEMENT SERIES', '(1) 5 MM FROSTED TOUGHENED GLASS', 3.132, 395.07, 1237.47, 5.825, [fW8], [], true, 'No'),
    createItem('W9', 483, 546, 'DURON 42MM CASEMENT SERIES', '(1) 5 MM FROSTED TOUGHENED GLASS', 2.842, 403.62, 1146.98, 5.376, [fW9], [], true, 'No'),
    createItem('W10', 406, 533, 'DURON 42MM CASEMENT SERIES', '(1) 5 MM FROSTED TOUGHENED GLASS', 2.325, 427.28, 993.44, 4.6, [fW10], [], true, 'No'),
    createItem('W11', 3404, 1499, 'DURON 60MM CASEMENT SERIES , DURON 60MM SLIDING SERIES', '(1,2,3,4) 5 MM BLACK GLASS', 54.929, 445.77, 24485.54, 132.109, [fW11_1, fW11_2, fW11_3], coupW11),
  ];
}
