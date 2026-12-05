import { useCallback, useState } from 'react';
import type {
  CustomAssetEntry,
  HybridModelValidation,
  ModelSlotId,
} from './modelRegistry';

export function useCustomAssets() {
  const [customAssets, setCustomAssets] = useState<
    Partial<Record<ModelSlotId, CustomAssetEntry>>
  >({});
  const [assetReports, setAssetReports] = useState<
    Partial<Record<ModelSlotId, HybridModelValidation | null>>
  >({});

  const loadAssetFile = useCallback((slot: ModelSlotId, file: File) => {
    const url = URL.createObjectURL(file);
    setCustomAssets((prev) => {
      const old = prev[slot];
      if (old?.url.startsWith('blob:')) URL.revokeObjectURL(old.url);
      return { ...prev, [slot]: { url, fileName: file.name, scale: 1, offsetY: 0 } };
    });
  }, []);

  const updateAssetTransform = useCallback(
    (slot: ModelSlotId, patch: Partial<Pick<CustomAssetEntry, 'scale' | 'offsetY'>>) => {
      setCustomAssets((prev) => {
        const current = prev[slot];
        return current ? { ...prev, [slot]: { ...current, ...patch } } : prev;
      });
    },
    [],
  );

  const resetAssetSlot = useCallback((slot: ModelSlotId) => {
    setCustomAssets((prev) => {
      const old = prev[slot];
      if (old?.url.startsWith('blob:')) URL.revokeObjectURL(old.url);
      const next = { ...prev };
      delete next[slot];
      return next;
    });
    setAssetReports((prev) => ({ ...prev, [slot]: null }));
  }, []);

  const reportAsset = useCallback(
    (slot: ModelSlotId, report: HybridModelValidation | null) => {
      setAssetReports((prev) => ({ ...prev, [slot]: report }));
    },
    [],
  );

  return {
    customAssets,
    assetReports,
    loadAssetFile,
    updateAssetTransform,
    resetAssetSlot,
    reportAsset,
  };
}
