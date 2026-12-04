import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type {
  CategorySchemaConfig,
  InventoryCategoryRecord,
} from '../types/inventory';
import {
  buildActiveDeviceCategories,
  DEVICE_INPUT_CATEGORIES,
  type DeviceCategoryDefinition,
} from '../utils/deviceCatalog';

interface CategoryDefinitionsContextValue {
  records: InventoryCategoryRecord[];
  activeCategories: DeviceCategoryDefinition[];
  categorySchemas: Record<string, CategorySchemaConfig>;
}

const CategoryDefinitionsContext =
  createContext<CategoryDefinitionsContextValue>({
    records: [],
    activeCategories: DEVICE_INPUT_CATEGORIES,
    categorySchemas: {},
  });

export function CategoryDefinitionsProvider({
  categories,
  categorySchemas = {},
  children,
}: {
  categories: InventoryCategoryRecord[];
  categorySchemas?: Record<string, CategorySchemaConfig>;
  children: ReactNode;
}) {
  const activeCategories = useMemo(
    () => buildActiveDeviceCategories(categories),
    [categories],
  );

  const value = useMemo(
    () => ({
      records: categories,
      activeCategories,
      categorySchemas,
    }),
    [categories, activeCategories, categorySchemas],
  );

  return (
    <CategoryDefinitionsContext.Provider value={value}>
      {children}
    </CategoryDefinitionsContext.Provider>
  );
}

export function useCategoryDefinitions(): CategoryDefinitionsContextValue {
  return useContext(CategoryDefinitionsContext);
}
