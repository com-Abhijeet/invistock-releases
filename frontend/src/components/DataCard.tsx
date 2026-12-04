import { Paper, Typography, Box } from "@mui/material";

export const DataCard = ({
  title,
  value,
  subtext,
  icon,
  color,
  onClick,
}: any) => {
  const valueStr = String(value ?? "");
  // Dynamically scale font size slightly for very long numbers/names so they fit on one line without ever clipping
  const dynamicFontSize =
    valueStr.length > 16
      ? "clamp(0.95rem, 1.15vw, 1.15rem)"
      : valueStr.length > 11
        ? "clamp(1.08rem, 1.35vw, 1.3rem)"
        : "clamp(1.2rem, 1.5vw, 1.45rem)";

  return (
    <Paper
      elevation={0}
      onClick={onClick}
      sx={{
        p: { xs: 1.75, sm: 2 },
        borderRadius: "14px",
        bgcolor: "#ffffff",
        border: "1px solid rgba(26, 39, 68, 0.08)",
        boxShadow: "0 2px 8px rgba(17, 24, 39, 0.025)",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        cursor: onClick ? "pointer" : "default",
        transition: "all 0.18s ease",
        "&:hover": onClick
          ? {
              borderColor: color || "primary.main",
              boxShadow: "0 6px 16px rgba(26, 39, 68, 0.07)",
              transform: "translateY(-1px)",
            }
          : undefined,
      }}
    >
      <Box>
        {/* Top Row: Title + Compact Icon so the Value below gets 100% full width */}
        <Box
          display="flex"
          justifyContent="space-between"
          alignItems="center"
          gap={1}
          mb={0.75}
        >
          <Typography
            variant="caption"
            color="text.secondary"
            fontWeight={700}
            textTransform="uppercase"
            sx={{
              letterSpacing: "0.03em",
              fontSize: "0.7rem",
              lineHeight: 1.25,
              wordBreak: "break-word",
            }}
          >
            {title}
          </Typography>
          {icon && (
            <Box
              sx={{
                p: 0.75,
                borderRadius: "9px",
                bgcolor: `${color}14`,
                color: color,
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {icon}
            </Box>
          )}
        </Box>

        {/* Full-Width Value: Never clipped with ellipsis */}
        <Typography
          fontWeight={800}
          sx={{
            color: color || "text.primary",
            fontSize: dynamicFontSize,
            lineHeight: 1.25,
            wordBreak: "break-word",
            overflowWrap: "anywhere",
          }}
        >
          {value}
        </Typography>
      </Box>

      {/* Full-Width Subtext: Wraps cleanly across lines without truncation */}
      {subtext && (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{
            mt: 0.75,
            fontSize: "0.73rem",
            lineHeight: 1.4,
            display: "block",
            whiteSpace: "normal",
            wordBreak: "break-word",
          }}
        >
          {subtext}
        </Typography>
      )}
    </Paper>
  );
};
