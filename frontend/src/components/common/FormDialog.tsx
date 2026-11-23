import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  IconButton,
  Typography,
  Box,
} from '@mui/material';

import CloseIcon from '@mui/icons-material/Close';
import { useRef, useState } from 'react';

interface Props {
  open: boolean;
  title: string;
  onClose: () => void;
  // Si devuelve una promesa, el botón queda bloqueado hasta que termine.
  onSave: () => void | Promise<unknown>;
  loading?: boolean;
  hideSaveButton?: boolean;
  children: React.ReactNode;
}

export default function FormDialog({
  open,
  title,
  onClose,
  onSave,
  loading = false,
  hideSaveButton = false,
  children,
}: Props) {

  const [busy, setBusy] = useState(false);

  // El ref bloquea un segundo clic inmediato aunque React todavía no haya
  // repintado el botón (pasa en equipos lentos); evita registros duplicados.
  const savingRef = useRef(false);

  const handleSave = async () => {

    if (savingRef.current) {
      return;
    }

    savingRef.current = true;
    setBusy(true);

    try {
      await onSave();
    } finally {
      savingRef.current = false;
      setBusy(false);
    }
  };

  const isSaving = busy || loading;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="md"
    >
      <DialogTitle
        sx={{
          pb: 1,
        }}
      >
        <Box
          display="flex"
          justifyContent="space-between"
          alignItems="center"
        >
          <Typography
            variant="h6"
            fontWeight="bold"
          >
            {title}
          </Typography>

          <IconButton onClick={onClose}>
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>

      <DialogContent
        dividers
        sx={{
          py: 3,
        }}
      >
        {children}
      </DialogContent>

      <DialogActions
        sx={{
          px: 3,
          py: 2,
        }}
      >
        <Button
          onClick={onClose}
        >
          Cancelar
        </Button>

        {!hideSaveButton && (

          <Button
            variant="contained"
            type="button"
            onClick={handleSave}
            disabled={isSaving}
          >
            {isSaving ? 'Guardando...' : 'Guardar'}
          </Button>

        )}
      </DialogActions>
    </Dialog>
  );
}