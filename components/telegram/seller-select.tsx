"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** የሸጠው ሰው (ኮሚሽኑ የሚቆጠርለት)፦ ሰራተኞችና አድሚኖች። */
export function SellerSelect({ id, sellers, defaultValue }: { id: string; sellers: { key: string; name: string }[]; defaultValue: string }) {
  const items = sellers.map((seller) => ({ value: seller.key, label: seller.name }));
  const initial = items.some((item) => item.value === defaultValue) ? defaultValue : (items[0]?.value ?? "");
  return (
    <Select name="sellerKey" items={items} defaultValue={initial} required>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
