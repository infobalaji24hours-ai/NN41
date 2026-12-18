import { CustomerRecord, CustomerDesignCardItem } from '../types/erp';
import { UPVCFrame, UPVCProject, GlassType, CouplingConnection } from '../types/upvc';
import { CostHead } from '../types/pricing';
import {
  DEFAULT_PRICING_CONFIG,
  recalculateFramePockets,
  calculateAssemblyBounds,
} from './upvcCalculations';
import {
  calculateQuotation,
  DEFAULT_COST_HEADS,
  DEFAULT_INVENTORY_ITEMS,
} from './pricing';

export const ERP_CUSTOMERS_STORAGE_KEY = 'upvc_erp_customers';

/**
 * Recalculate quotation and prices for a list of designs using current pricing config and inventory.
 */
export function recalculateCustomerDesigns(
  rawList: CustomerDesignCardItem[],
  customerId?: string
): CustomerDesignCardItem[] {
  let template = DEFAULT_COST_HEADS;
  if (typeof window !== 'undefined' && customerId) {
    try {
      const savedTemplate =
        localStorage.getItem(`upvc_pricing_template_${customerId}`) ||
        localStorage.getItem('upvc_pricing_template_active') ||
        localStorage.getItem('upvc_pricing_template_global');
      if (savedTemplate) {
        const parsed = JSON.parse(savedTemplate);
        if (Array.isArray(parsed) && parsed.length > 0) {
          template = parsed.map((h: CostHead) => {
            if (h.id === 20 && (!h.rate || h.rate === 0)) {
              return { ...h, rate: 18, name: 'GST', visibility: 'Show in Quote Window' };
            }
            if (h.id === 18 && (h.rate === undefined || h.rate === null || isNaN(h.rate))) {
              return { ...h, rate: 2000, name: 'Loading And Unloading' };
            }
            return h;
          });
        }
      }
    } catch (e) {}
  }

  let inventory = DEFAULT_INVENTORY_ITEMS;
  if (typeof window !== 'undefined' && customerId) {
    try {
      const savedInv = localStorage.getItem(`upvc_inventory_items_${customerId}`);
      if (savedInv) {
        const parsed = JSON.parse(savedInv);
        if (Array.isArray(parsed) && parsed.length > 0) inventory = parsed;
      }
    } catch (e) {}
  }

  const totalUnits = rawList.reduce((sum, d) => sum + (d.quantity || 1), 0);

  return rawList.map((d) => {
    const quote = calculateQuotation(d, template, inventory, totalUnits);
    const calculatedUnitTotal = Math.round(quote.find((q) => q.id === 21)?.value || d.unitPrice || 0);
    const qty = d.quantity || 1;
    return {
      ...d,
      unitPrice: calculatedUnitTotal,
      totalPrice: calculatedUnitTotal * qty,
    };
  });
}

/**
 * Generate initial sample designs for showcase customers (CUST-001, CUST-002)
 */
export const getInitialDesignsForCustomer = (
  customer: CustomerRecord | { id: string; name?: string; brand?: string }
): CustomerDesignCardItem[] => {
  const custName = customer.name || 'Client';

  // Arun Kumar (CUST-002) initial design
  if (customer.id === 'CUST-002') {
    const f: UPVCFrame = {
      id: `f-${customer.id}-W1`,
      name: 'F1',
      x: 0,
      y: 0,
      width: 1200,
      height: 1500,
      frameProfileWidth: 60,
      mullionProfileWidth: 74,
      sashProfileWidth: 60,
      color: 'white',
      series: 'casement_60',
      mullions: [{ id: `mul-W1`, orientation: 'vertical', position: 600 }],
      pockets: [],
      reinforcement: 'steel_1.5mm',
      drainageCaps: true,
    };
    f.pockets = recalculateFramePockets(f).map((pkt, idx) => ({
      ...pkt,
      sashType: idx === 0 ? 'casement_left' : 'casement_right',
      glassType: 'clear_6mm',
    }));

    const projectData: UPVCProject = {
      id: `proj_${customer.id}_W1`,
      name: `W1 2-Sash Casement`,
      clientName: custName,
      referenceNo: 'W1',
      date: new Date().toISOString(),
      frames: [f],
      couplings: [],
      pricingConfig: DEFAULT_PRICING_CONFIG,
    };

    return [
      {
        id: `des-${customer.id}-w1`,
        tag: 'W1',
        type: 'Casement',
        location: 'Hall',
        width: 1200,
        height: 1500,
        seriesName: 'PROMINANCE 60MM CASEMENT',
        quantity: 1,
        unitPrice: 19715,
        totalPrice: 19715,
        projectData,
        glassType: 'clear_6mm',
        profileColor: 'white',
        floorDistance: 900,
      },
    ];
  }

  // Rajmal Yadav (CUST-001) or other showcase customer: W10 down to W1
  const createSlidingCard = (
    tag: string,
    location: string,
    unitPrice: number,
    width = 1200,
    height = 1700
  ): CustomerDesignCardItem => {
    const f: UPVCFrame = {
      id: `f-${customer.id}-${tag}`,
      name: 'F1',
      x: 0,
      y: 0,
      width,
      height,
      frameProfileWidth: 60,
      mullionProfileWidth: 74,
      sashProfileWidth: 60,
      color: 'white',
      series: 'sliding_62',
      mullions: [{ id: `mul-${tag}`, orientation: 'vertical', position: Math.round(width / 2) }],
      pockets: [],
      reinforcement: 'steel_1.5mm',
      drainageCaps: true,
    };

    f.pockets = recalculateFramePockets(f).map((pkt, idx) => ({
      ...pkt,
      sashType: idx === 0 ? 'slider_arrow_right' : 'slider_arrow_left',
      glassType: 'clear_6mm',
    }));

    const projectData: UPVCProject = {
      id: `proj_${customer.id}_${tag}`,
      name: `${tag} 2-Track Slider`,
      clientName: custName,
      referenceNo: tag,
      date: new Date().toISOString(),
      frames: [f],
      couplings: [],
      pricingConfig: DEFAULT_PRICING_CONFIG,
    };

    return {
      id: `des-${customer.id}-${tag.toLowerCase()}`,
      tag,
      type: 'Sliding',
      location,
      width,
      height,
      seriesName: 'DURON 60MM SLIDING SERIES',
      quantity: 1,
      unitPrice,
      totalPrice: unitPrice,
      projectData,
      glassType: 'clear_6mm',
      profileColor: 'white',
      floorDistance: 900,
    };
  };

  const createW1CombinationCard = (): CustomerDesignCardItem => {
    const totalW = 2065;
    const totalH = 1597;
    const f1Width = 305;
    const f2Width = 1451;
    const f3Width = 305;
    const couplerGap = 2;

    const f1: UPVCFrame = {
      id: `f-${customer.id}-W1-F1`,
      name: 'F1 (Fixed Left)',
      x: 0,
      y: 0,
      width: f1Width,
      height: totalH,
      frameProfileWidth: 60,
      mullionProfileWidth: 60,
      sashProfileWidth: 60,
      color: 'white',
      series: 'casement_60',
      mullions: [],
      pockets: [],
      reinforcement: 'steel_1.5mm',
      drainageCaps: true,
    };
    f1.pockets = recalculateFramePockets(f1).map((pkt) => ({
      ...pkt,
      sashType: 'fixed',
      glassType: 'clear_6mm',
    }));

    const f2: UPVCFrame = {
      id: `f-${customer.id}-W1-F2`,
      name: 'F2 (3-Track Slider)',
      x: f1Width + couplerGap,
      y: 0,
      width: f2Width,
      height: totalH,
      frameProfileWidth: 60,
      mullionProfileWidth: 60,
      sashProfileWidth: 60,
      color: 'white',
      series: 'sliding_88',
      mullions: [
        { id: `mul-w1-1`, orientation: 'vertical', position: Math.round(f2Width / 3) },
        { id: `mul-w1-2`, orientation: 'vertical', position: Math.round((f2Width * 2) / 3) },
      ],
      pockets: [],
      reinforcement: 'steel_1.5mm',
      drainageCaps: true,
    };
    f2.pockets = recalculateFramePockets(f2).map((pkt, idx) => ({
      ...pkt,
      sashType: idx === 0 ? 'slider_arrow_right' : idx === 1 ? 'slider_arrow_left' : 'slider_arrow_left',
      hasMesh: idx === 2,
      glassType: 'clear_6mm',
    }));

    const f3: UPVCFrame = {
      id: `f-${customer.id}-W1-F3`,
      name: 'F3 (Fixed Right)',
      x: f1Width + couplerGap + f2Width + couplerGap,
      y: 0,
      width: f3Width,
      height: totalH,
      frameProfileWidth: 60,
      mullionProfileWidth: 60,
      sashProfileWidth: 60,
      color: 'white',
      series: 'casement_60',
      mullions: [],
      pockets: [],
      reinforcement: 'steel_1.5mm',
      drainageCaps: true,
    };
    f3.pockets = recalculateFramePockets(f3).map((pkt) => ({
      ...pkt,
      sashType: 'fixed',
      glassType: 'clear_6mm',
    }));

    const couplings: CouplingConnection[] = [
      {
        id: `coup-w1-1`,
        sourceFrameId: f1.id,
        targetFrameId: f2.id,
        direction: 'horizontal',
        couplerType: 'flat_2mm',
        gap: couplerGap,
        couplerWidth: couplerGap,
        alignment: 'top',
      },
      {
        id: `coup-w1-2`,
        sourceFrameId: f2.id,
        targetFrameId: f3.id,
        direction: 'horizontal',
        couplerType: 'flat_2mm',
        gap: couplerGap,
        couplerWidth: couplerGap,
        alignment: 'top',
      },
    ];

    const projectData: UPVCProject = {
      id: `proj_${customer.id}_W1`,
      name: `W1 - ${custName}`,
      clientName: custName,
      referenceNo: 'W1',
      date: new Date().toISOString(),
      frames: [f1, f2, f3],
      couplings,
      pricingConfig: DEFAULT_PRICING_CONFIG,
    };

    return {
      id: `des-${customer.id}-w1`,
      tag: 'W1',
      type: 'combination_slider',
      location: 'Foyer',
      width: totalW,
      height: totalH,
      seriesName: 'DURON 3-TRACK COMBINATION (FIXED + 3T SLIDER + FIXED)',
      designName: '3 TRACK + FIXED',
      glassName: '6 MM CLEAR TOUGHNED',
      quantity: 1,
      unitPrice: 20235,
      totalPrice: 20235,
      projectData,
      glassType: 'clear_6mm',
      profileColor: 'white',
      floorDistance: 900,
    };
  };

  const rawList = [
    createW1CombinationCard(),
    createSlidingCard('W2', 'Study', 13638.11),
    createSlidingCard('W3', 'Balcony', 11609.06),
    createSlidingCard('W4', 'Room 2', 11609.06),
    createSlidingCard('W5', 'Room 1', 11609.06),
    createSlidingCard('W6', 'Kitchen', 10745.54),
    createSlidingCard('W7', 'Dining', 10745.54),
    createSlidingCard('W8', 'Hall', 10745.54),
    createSlidingCard('W9', 'Bed Room', 10745.54),
    createSlidingCard('W10', 'Bed Room', 10745.54),
  ];

  return recalculateCustomerDesigns(rawList, customer.id);
};

/**
 * Auto-sanitizes customer designs to ensure all sliding windows have mathematically
 * equal bay spacing and aligned pockets, fixing legacy or unscaled mullions.
 */
export function sanitizeCustomerDesigns(list: CustomerDesignCardItem[]): CustomerDesignCardItem[] {
  return list.map((d) => {
    if (!d.projectData || !d.projectData.frames || d.projectData.frames.length === 0) return d;
    let modified = false;
    const frames = d.projectData.frames.map((f) => {
      const isSliding =
        d.type?.toLowerCase().includes('sliding') ||
        f.series?.startsWith('sliding') ||
        (f.pockets || []).some(
          (p) => p.sashType && (p.sashType.startsWith('slider_') || p.sashType === 'mesh_sash')
        );

      if (isSliding && f.mullions && f.mullions.length > 0) {
        const vMulls = f.mullions.filter((m) => m.orientation === 'vertical');
        if (vMulls.length > 0) {
          const numPanels = Math.max(2, vMulls.length + 1);
          let mullChanged = false;
          const newMulls = f.mullions.map((m) => {
            if (m.orientation === 'vertical') {
              const idx = vMulls.findIndex((vm) => vm.id === m.id);
              if (idx >= 0) {
                const expectedPos = Number(((f.width / numPanels) * (idx + 1)).toFixed(1));
                if (Math.abs(m.position - expectedPos) > 0.5) {
                  mullChanged = true;
                  return { ...m, position: expectedPos };
                }
              }
            }
            return m;
          });

          if (mullChanged) {
            modified = true;
            const updatedF = { ...f, mullions: newMulls };
            updatedF.pockets = recalculateFramePockets(updatedF);
            return updatedF;
          }
        }
      }
      return f;
    });

    if (modified) {
      return {
        ...d,
        projectData: {
          ...d.projectData,
          frames,
        },
      };
    }
    return d;
  });
}

/**
 * Get all designs for a specific customer from localStorage, initializing if needed.
 */
export function getCustomerDesigns(
  customer: CustomerRecord | { id: string; name?: string; brand?: string }
): CustomerDesignCardItem[] {
  if (typeof window === 'undefined') return [];

  const storageKey = `upvc_cust_designs_${customer.id}`;
  const isRajmal = customer.id === 'CUST-001' || customer.name?.toLowerCase().includes('rajmal');

  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        let list = sanitizeCustomerDesigns(parsed);

        // Auto-heal Rajmal Yadav's W1 to ensure it matches the authentic 3-frame combination window
        if (isRajmal) {
          const w1Idx = list.findIndex((it) => it.tag === 'W1' || it.id?.includes('w1'));
          const freshW1 = getInitialDesignsForCustomer(customer).find((it) => it.tag === 'W1');
          let needsUpdate = false;

          if (freshW1) {
            if (w1Idx === -1) {
              list.unshift(freshW1);
              needsUpdate = true;
            } else {
              const currentW1 = list[w1Idx];
              const fCount = currentW1.projectData?.frames?.length || 0;
              if (fCount < 3 || currentW1.width !== 2065 || currentW1.height !== 1597) {
                list[w1Idx] = {
                  ...freshW1,
                  id: currentW1.id || freshW1.id,
                };
                needsUpdate = true;
              }
            }
          }

          // Ensure natural sorting from W1, W2 up to W10
          if (list[0]?.tag !== 'W1') {
            list.sort((a, b) => {
              const numA = parseInt(a.tag.replace(/\D/g, ''), 10) || 999;
              const numB = parseInt(b.tag.replace(/\D/g, ''), 10) || 999;
              return numA - numB;
            });
            needsUpdate = true;
          }

          if (needsUpdate) {
            try {
              localStorage.setItem(storageKey, JSON.stringify(list));
            } catch (e) {}
          }
        }

        return list;
      }
    }
  } catch (e) {}

  // If uninitialized in localStorage:
  if (customer.id === 'CUST-001' || customer.id === 'CUST-002') {
    const initialList = sanitizeCustomerDesigns(getInitialDesignsForCustomer(customer));
    try {
      localStorage.setItem(storageKey, JSON.stringify(initialList));
    } catch (e) {}
    return initialList;
  }

  return [];
}

/**
 * Calculate totals across an array of designs.
 */
export function calculateCustomerTotals(designs: CustomerDesignCardItem[]): {
  totalAmount: number;
  designsCount: number;
  qtyCount: number;
} {
  const totalAmount = designs.reduce((sum, d) => {
    const p =
      d.totalPrice !== undefined && d.totalPrice !== null
        ? d.totalPrice
        : (d.unitPrice || 0) * (d.quantity || 1);
    return sum + p;
  }, 0);

  const designsCount = designs.length;
  const qtyCount = designs.reduce((sum, d) => sum + (d.quantity || 1), 0);

  return {
    totalAmount: Math.round(totalAmount),
    designsCount,
    qtyCount,
  };
}

/**
 * Compute the live summary (amount, designs count, quantity) for any customer.
 * This is the single source of truth for both CustomersView and CustomerProjectView.
 */
export function getCustomerSummary(
  customer: CustomerRecord | { id: string; name?: string; projectValue?: number; totalSpent?: number; designsCount?: number; qtyCount?: number }
): {
  totalAmount: number;
  designsCount: number;
  qtyCount: number;
} {
  if (typeof window === 'undefined') {
    return {
      totalAmount: customer.projectValue || customer.totalSpent || 0,
      designsCount: customer.designsCount || 0,
      qtyCount: customer.qtyCount || 0,
    };
  }

  const designs = getCustomerDesigns(customer);
  if (designs && designs.length > 0) {
    return calculateCustomerTotals(designs);
  }

  return {
    totalAmount: 0,
    designsCount: 0,
    qtyCount: 0,
  };
}

/**
 * Synchronize a single CustomerRecord with their actual designs in localStorage.
 */
export function syncCustomerRecord(customer: CustomerRecord): CustomerRecord {
  const summary = getCustomerSummary(customer);
  return {
    ...customer,
    projectValue: summary.totalAmount,
    totalSpent: summary.totalAmount,
    designsCount: summary.designsCount,
    qtyCount: summary.qtyCount,
    totalProjects: summary.designsCount > 0 ? summary.designsCount : customer.totalProjects || 0,
  };
}

/**
 * Synchronize all customers in the list with their designs in localStorage,
 * and persist back to localStorage.
 */
export function syncAllCustomers(customers: CustomerRecord[]): CustomerRecord[] {
  const synced = customers.map((c) => syncCustomerRecord(c));
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(ERP_CUSTOMERS_STORAGE_KEY, JSON.stringify(synced));
    } catch (e) {}
  }
  return synced;
}

/**
 * Save updated designs for a customer and immediately synchronize their CustomerRecord
 * in localStorage and notify all listeners.
 */
export function saveCustomerDesignsAndSync(
  customerId: string,
  designs: CustomerDesignCardItem[],
  onCustomerUpdated?: (updated: CustomerRecord) => void
): {
  totalAmount: number;
  designsCount: number;
  qtyCount: number;
} {
  const totals = calculateCustomerTotals(designs);

  if (typeof window !== 'undefined') {
    try {
      // 1. Save designs
      localStorage.setItem(`upvc_cust_designs_${customerId}`, JSON.stringify(designs));

      // 2. Update customer record in customers storage
      const rawCustomers = localStorage.getItem(ERP_CUSTOMERS_STORAGE_KEY);
      if (rawCustomers) {
        const parsed: CustomerRecord[] = JSON.parse(rawCustomers);
        if (Array.isArray(parsed)) {
          let updatedCust: CustomerRecord | null = null;
          const updatedList = parsed.map((c) => {
            if (c.id === customerId) {
              updatedCust = {
                ...c,
                projectValue: totals.totalAmount,
                totalSpent: totals.totalAmount,
                designsCount: totals.designsCount,
                qtyCount: totals.qtyCount,
                totalProjects: totals.designsCount > 0 ? totals.designsCount : c.totalProjects || 0,
              };
              return updatedCust;
            }
            return c;
          });

          localStorage.setItem(ERP_CUSTOMERS_STORAGE_KEY, JSON.stringify(updatedList));

          if (updatedCust && onCustomerUpdated) {
            onCustomerUpdated(updatedCust);
          }
        }
      }

      // 3. Dispatch global event so CustomersView and Dashboard immediately re-render
      window.dispatchEvent(
        new CustomEvent('upvc_customer_designs_changed', {
          detail: {
            customerId,
            totalAmount: totals.totalAmount,
            designsCount: totals.designsCount,
            qtyCount: totals.qtyCount,
          },
        })
      );
    } catch (e) {
      console.error('Error in saveCustomerDesignsAndSync:', e);
    }
  }

  return totals;
}
