"use client";

import { useEffect, useState } from "react";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { Box, Typography } from "@mui/material";
import { getCategorySales } from "../../lib/api/inventoryDashboardService";
import type {
  CategorySales,
  DashboardFilter,
} from "../../lib/types/inventoryDashboardTypes";
import { formatIndianNumber } from "../../utils/formatNumber";
import ExpandableChartCard from "../common/ExpandableChartCard";

const COLORS = [
  "#1976d2",
  "#7e57c2",
  "#26a69a",
  "#ffa726",
  "#ec407a",
  "#66bb6a",
  "#ff7043",
  "#ab47bc",
  "#26c6da",
  "#ef5350",
];

export default function CategoryWiseSales({
  filters,
}: {
  filters: DashboardFilter;
}) {
  const [data, setData] = useState<CategorySales[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>("");

  useEffect(() => {
    getCategorySales(filters).then((res) => {
      setData(res);
      if (res.length > 0) {
        setActiveCategory(res[0].category);
      }
    });
  }, [filters]);

  const activeCategoryObj = data.find((d) => d.category === activeCategory);
  const subcategories = activeCategoryObj?.subcategories || [];

  const renderContent = (isExpanded = false) => (
    <Box display="flex" gap={2} flexWrap="wrap" height="100%">
      {/* Left: Pie Chart */}
      <Box
        flex={1}
        minWidth={240}
        height={isExpanded ? "100%" : 245}
        className="no-expand-click"
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="category_sales"
              nameKey="category"
              outerRadius={isExpanded ? 140 : 78}
              innerRadius={isExpanded ? 75 : 46}
              cx="50%"
              cy="50%"
              onClick={(entry) => setActiveCategory(entry.category)}
              isAnimationActive={false}
            >
              {data.map((_entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={COLORS[index % COLORS.length]}
                  cursor="pointer"
                  stroke="transparent"
                />
              ))}
            </Pie>
            <Tooltip
              formatter={(val: number) => `₹${formatIndianNumber(val)}`}
            />
            <Legend wrapperStyle={{ fontSize: "0.75rem" }} />
          </PieChart>
        </ResponsiveContainer>
      </Box>

      {/* Right: Subcategory List Styled */}
      <Box flex={1} minWidth={220} className="no-expand-click">
        <Typography fontWeight={600} variant="body2" mb={1}>
          {activeCategory || "Category"} — Subcategories
        </Typography>

        <Box
          display="flex"
          flexDirection="column"
          gap={0.75}
          maxHeight={isExpanded ? "55vh" : 210}
          overflow="auto"
        >
          {subcategories.length > 0 ? (
            subcategories.map((item, idx) => (
              <Box
                key={idx}
                display="flex"
                justifyContent="space-between"
                alignItems="center"
                px={1.5}
                py={0.85}
                borderRadius={1.5}
                bgcolor={idx % 2 === 0 ? "#f8fafc" : "#ffffff"}
                border="1px solid rgba(0,0,0,0.05)"
                fontSize="0.85rem"
              >
                <Typography width="10%" fontWeight={600} variant="body2">
                  {idx + 1}.
                </Typography>
                <Typography width="58%" variant="body2">
                  {item.subcategory}
                </Typography>
                <Typography
                  width="32%"
                  textAlign="right"
                  fontWeight={700}
                  variant="body2"
                >
                  ₹{formatIndianNumber(item.subcategory_sales || 0)}
                </Typography>
              </Box>
            ))
          ) : (
            <Typography variant="body2" color="text.secondary">
              No subcategories available.
            </Typography>
          )}
        </Box>
      </Box>
    </Box>
  );

  return (
    <ExpandableChartCard
      title="Category & Subcategory Net Sales"
      subtitle="Click a slice to drill down or click header to expand"
      badge={activeCategory || undefined}
      height={250}
      expandedChildren={renderContent(true)}
    >
      {renderContent(false)}
    </ExpandableChartCard>
  );
}
