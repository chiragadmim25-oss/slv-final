"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  DEFAULT_DATE_RANGE,
  getDateRangeLabel,
  parseDateRange,
  type DateRangeDays,
} from "@/lib/date-range";

interface DateRangeContextValue {
  range: DateRangeDays;
  rangeLabel: string;
  setRange: (days: DateRangeDays) => void;
  buildHref: (pathname: string) => string;
}

const DateRangeContext = React.createContext<DateRangeContextValue>({
  range: DEFAULT_DATE_RANGE,
  rangeLabel: getDateRangeLabel(DEFAULT_DATE_RANGE),
  setRange: () => {},
  buildHref: (pathname: string) => `${pathname}?range=${DEFAULT_DATE_RANGE}`,
});

function SearchParamsSync({
  onSync,
}: {
  onSync: (range: DateRangeDays, queryString: string) => void;
}) {
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();
  const range = parseDateRange(searchParams.get("range"));

  React.useEffect(() => {
    onSync(range, queryString);
  }, [onSync, range, queryString]);

  return null;
}

export function DateRangeProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [range, setRangeState] = React.useState<DateRangeDays>(DEFAULT_DATE_RANGE);
  const queryStringRef = React.useRef<string>("");

  const handleSync = React.useCallback((nextRange: DateRangeDays, queryString: string) => {
    queryStringRef.current = queryString;
    setRangeState(nextRange);
  }, []);

  const setRange = React.useCallback(
    (days: DateRangeDays) => {
      setRangeState(days);
      const params = new URLSearchParams(queryStringRef.current);
      params.set("range", String(days));
      const nextQuery = params.toString();
      queryStringRef.current = nextQuery;
      router.replace(`${pathname}?${nextQuery}`, { scroll: false });
    },
    [pathname, router],
  );

  const buildHref = React.useCallback(
    (targetPath: string) => `${targetPath}?range=${range}`,
    [range],
  );

  const value = React.useMemo<DateRangeContextValue>(
    () => ({
      range,
      rangeLabel: getDateRangeLabel(range),
      setRange,
      buildHref,
    }),
    [range, setRange, buildHref],
  );

  return (
    <DateRangeContext.Provider value={value}>
      <React.Suspense fallback={null}>
        <SearchParamsSync onSync={handleSync} />
      </React.Suspense>
      {children}
    </DateRangeContext.Provider>
  );
}

export function useDateRange(): DateRangeContextValue {
  return React.useContext(DateRangeContext);
}
