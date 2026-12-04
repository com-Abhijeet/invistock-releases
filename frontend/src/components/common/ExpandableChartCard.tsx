"use client";

import React, { useState, type ReactNode } from "react";
import {
  Box,
  Paper,
  Typography,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  Tooltip,
  Stack,
  Chip,
  alpha,
} from "@mui/material";
import { Maximize2, Minimize2, X } from "lucide-react";
import theme from "../../../theme";

interface ExpandableChartCardProps {
  title: string;
  subtitle?: string;
  badge?: string;
  headerActions?: ReactNode;
  children: ReactNode;
  /** Optional custom content to render when expanded (e.g., taller chart or extra details) */
  expandedChildren?: ReactNode;
  /** Default height of the body in compact mode */
  height?: number | string;
  /** Height of the body inside the expanded modal */
  expandedHeight?: number | string;
}

export default function ExpandableChartCard({
  title,
  subtitle,
  badge,
  headerActions,
  children,
  expandedChildren,
  height = 290,
  expandedHeight = "68vh",
}: ExpandableChartCardProps) {
  const [expanded, setExpanded] = useState(false);

  const handleCardClick = (e: React.MouseEvent<HTMLElement>) => {
    // Do not trigger expand if user clicked an interactive control inside the card
    const target = e.target as HTMLElement;
    if (
      target.closest(
        "button, a, input, select, [role='button'], [role='combobox'], [role='listbox'], .MuiToggleButton-root, .MuiSelect-select, .MuiMenuItem-root, .no-expand-click",
      )
    ) {
      return;
    }
    setExpanded(true);
  };

  return (
    <>
      <Paper
        elevation={0}
        onClick={handleCardClick}
        sx={{
          p: 2.5,
          borderRadius: "16px",
          bgcolor: "#ffffff",
          border: "1px solid rgba(26, 39, 68, 0.08)",
          boxShadow: "0 2px 10px rgba(17, 24, 39, 0.03)",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          cursor: "pointer",
          transition: "all 0.2s ease",
          "&:hover": {
            borderColor: alpha(theme.palette.primary.main, 0.25),
            boxShadow: "0 8px 24px rgba(26, 39, 68, 0.08)",
            transform: "translateY(-1px)",
          },
        }}
      >
        {/* Card Header */}
        <Box
          display="flex"
          justifyContent="space-between"
          alignItems="flex-start"
          gap={1.5}
          mb={2}
          flexWrap="wrap"
        >
          <Box>
            <Stack direction="row" alignItems="center" spacing={1}>
              <Typography
                variant="subtitle1"
                fontWeight={700}
                color="text.primary"
                sx={{ fontSize: "0.98rem", lineHeight: 1.3 }}
              >
                {title}
              </Typography>
              {badge && (
                <Chip
                  size="small"
                  label={badge}
                  sx={{
                    height: 20,
                    fontSize: "0.7rem",
                    fontWeight: 600,
                    bgcolor: alpha(theme.palette.primary.main, 0.08),
                    color: theme.palette.primary.main,
                  }}
                />
              )}
            </Stack>
            {subtitle && (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ display: "block", mt: 0.25 }}
              >
                {subtitle}
              </Typography>
            )}
          </Box>

          <Stack
            direction="row"
            alignItems="center"
            spacing={1}
            className="no-expand-click"
            onClick={(e) => e.stopPropagation()}
          >
            {headerActions}
            <Tooltip title="Click to expand graph">
              <IconButton
                size="small"
                onClick={() => setExpanded(true)}
                sx={{
                  bgcolor: alpha(theme.palette.primary.main, 0.05),
                  color: theme.palette.text.secondary,
                  borderRadius: "8px",
                  p: 0.75,
                  "&:hover": {
                    bgcolor: alpha(theme.palette.primary.main, 0.12),
                    color: theme.palette.primary.main,
                  },
                }}
              >
                <Maximize2 size={15} />
              </IconButton>
            </Tooltip>
          </Stack>
        </Box>

        {/* Compact Chart Body */}
        <Box
          sx={{
            flexGrow: 1,
            height,
            minHeight: height,
            width: "100%",
            position: "relative",
          }}
        >
          {children}
        </Box>
      </Paper>

      {/* Expanded Full-Resolution Graph Dialog */}
      <Dialog
        open={expanded}
        onClose={() => setExpanded(false)}
        maxWidth="xl"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: "20px",
            bgcolor: "#ffffff",
            p: 1,
            maxHeight: "92vh",
          },
        }}
      >
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            pb: 1.5,
            borderBottom: "1px solid rgba(0,0,0,0.06)",
          }}
        >
          <Box>
            <Stack direction="row" alignItems="center" spacing={1.25}>
              <Typography variant="h6" fontWeight={800} color="text.primary">
                {title}
              </Typography>
              {badge && (
                <Chip
                  size="small"
                  label={badge}
                  color="primary"
                  variant="outlined"
                />
              )}
            </Stack>
            {subtitle && (
              <Typography variant="caption" color="text.secondary">
                {subtitle}
              </Typography>
            )}
          </Box>

          <Stack direction="row" alignItems="center" spacing={1.5}>
            {headerActions}
            <Tooltip title="Minimize">
              <IconButton
                onClick={() => setExpanded(false)}
                size="small"
                sx={{
                  bgcolor: "rgba(0,0,0,0.04)",
                  borderRadius: "10px",
                  p: 1,
                }}
              >
                <Minimize2 size={18} />
              </IconButton>
            </Tooltip>
            <Tooltip title="Close (Esc)">
              <IconButton
                onClick={() => setExpanded(false)}
                size="small"
                sx={{
                  bgcolor: "rgba(0,0,0,0.04)",
                  borderRadius: "10px",
                  p: 1,
                }}
              >
                <X size={18} />
              </IconButton>
            </Tooltip>
          </Stack>
        </DialogTitle>

        <DialogContent sx={{ pt: 3, pb: 3 }}>
          <Box sx={{ height: expandedHeight, width: "100%", mt: 1 }}>
            {expandedChildren || children}
          </Box>
        </DialogContent>
      </Dialog>
    </>
  );
}
