import { useEffect, useState } from "react";
import { Stack, TextField, Typography } from "@mui/material";
import FormDialog from "../common/FormDialog";
import { useNotification } from "../../context/NotificationContext";

interface Props {
    open: boolean;
    title: string;
    description: string;
    onClose: () => void;
    // Si devuelve una promesa, el botón queda bloqueado hasta que termine.
    onConfirm: (reason: string) => void | Promise<unknown>;
}

export default function CancelActionDialog({
    open,
    title,
    description,
    onClose,
    onConfirm,
}: Props) {

    const { showError } = useNotification();

    const [reason, setReason] = useState("");

    // El motivo se limpia al cerrar el diálogo, no al confirmar: así un
    // segundo clic no se confunde con un motivo vacío y, si la anulación
    // falla, el texto escrito no se pierde.
    useEffect(() => {
        if (!open) {
            setReason("");
        }
    }, [open]);

    const handleSave = async () => {

        if (!reason.trim()) {
            showError("Debe indicar el motivo de la anulación");
            return;
        }

        await onConfirm(reason);
    };

    return (

        <FormDialog
            open={open}
            title={title}
            onClose={onClose}
            onSave={handleSave}
        >

            <Stack spacing={2}>

                <Typography color="text.secondary">
                    {description}
                </Typography>

                <TextField
                    fullWidth
                    multiline
                    minRows={2}
                    label="Motivo de la anulación"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    required
                />

            </Stack>

        </FormDialog>

    );

}
