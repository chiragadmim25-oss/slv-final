"use client";

import * as React from "react";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowLeft, ArrowRight, GripVertical, ImagePlus, Star, Trash2 } from "lucide-react";
import {
  uploadPropertyPhoto,
  validatePropertyPhotoFile,
  type UploadedPropertyMedia,
} from "@/lib/media/upload-property-photo";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface SortablePhotoCardProps {
  id: string;
  url: string;
  isCover: boolean;
  canEdit: boolean;
  index: number;
  total: number;
  onSetCover: () => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}

function SortablePhotoCard({
  id,
  url,
  isCover,
  canEdit,
  index,
  total,
  onSetCover,
  onMove,
  onRemove,
}: SortablePhotoCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id,
    disabled: !canEdit,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "slv-glass-inner group relative overflow-hidden p-2 transition-shadow",
        isDragging && "z-20 opacity-85 shadow-xl",
      )}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[12px] bg-[#dfe4f8]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={`Property photo ${index + 1}`}
          className="h-full w-full object-cover"
        />
        <div className="absolute top-2 left-2 flex items-center gap-1.5">
          {isCover ? <StatusBadge status="Cover" tone="indigo" /> : null}
        </div>
        {canEdit ? (
          <button
            type="button"
            aria-label={`Drag to reorder photo ${index + 1}`}
            className="text-slv-text absolute top-2 right-2 cursor-grab rounded-[8px] bg-white/90 p-1.5 shadow-sm hover:bg-white active:cursor-grabbing"
            {...attributes}
            {...listeners}
          >
            <GripVertical className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant={isCover ? "default" : "secondary"}
            disabled={!canEdit || isCover}
            onClick={onSetCover}
            title={
              !canEdit
                ? "Requires edit permission"
                : isCover
                  ? "Currently the cover photo"
                  : "Set as cover photo"
            }
          >
            <Star className="h-3.5 w-3.5" aria-hidden="true" />
            {isCover ? "Cover" : "Set cover"}
          </Button>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={`Move photo ${index + 1} earlier`}
            disabled={!canEdit || index === 0}
            onClick={() => onMove(-1)}
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={`Move photo ${index + 1} later`}
            disabled={!canEdit || index === total - 1}
            onClick={() => onMove(1)}
          >
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={`Delete photo ${index + 1}`}
            disabled={!canEdit}
            onClick={onRemove}
            className="text-status-red-text hover:bg-status-red-bg"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}

export interface LivePhotosManagerProps {
  propertyId: string;
  media: UploadedPropertyMedia[];
  canEdit: boolean;
  onChange: () => void;
}

export function LivePhotosManager({
  propertyId,
  media,
  canEdit,
  onChange,
}: LivePhotosManagerProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [optimisticItems, setOptimisticItems] = React.useState<UploadedPropertyMedia[] | null>(
    null,
  );
  const items = optimisticItems ?? media;
  const [uploading, setUploading] = React.useState(false);
  const [isDraggingOver, setIsDraggingOver] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<UploadedPropertyMedia | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !canEdit) return;
    const files = Array.from(fileList);

    for (const file of files) {
      const err = validatePropertyPhotoFile(file);
      if (err) {
        toast.error(err);
        return;
      }
    }

    setUploading(true);
    try {
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        if (!file) continue;
        await uploadPropertyPhoto(propertyId, file, items.length === 0 && i === 0);
      }
      toast.success(`Uploaded ${files.length} photo${files.length === 1 ? "" : "s"}`);
      onChange();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const persistOrder = async (nextItems: UploadedPropertyMedia[]) => {
    setOptimisticItems(nextItems);
    const res = await fetch(`/api/properties/${propertyId}/media`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reorder",
        ordered_ids: nextItems.map((m) => m.id),
      }),
    });
    setOptimisticItems(null);
    if (!res.ok) {
      toast.error("Failed to save photo order");
      onChange();
      return;
    }
    toast.success("Photo order updated");
    onChange();
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = items.findIndex((m) => m.id === active.id);
    const newIndex = items.findIndex((m) => m.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    void persistOrder(arrayMove(items, oldIndex, newIndex));
  };

  const handleMove = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= items.length) return;
    void persistOrder(arrayMove(items, index, target));
  };

  const handleSetCover = async (mediaId: string) => {
    const res = await fetch(`/api/properties/${propertyId}/media`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_cover", media_id: mediaId }),
    });
    if (!res.ok) {
      toast.error("Could not set cover photo");
      return;
    }
    toast.success("Cover photo updated");
    onChange();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/properties/${propertyId}/media/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error("Could not delete photo");
        return;
      }
      toast.success("Photo deleted");
      setDeleteTarget(null);
      onChange();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (canEdit) setIsDraggingOver(true);
        }}
        onDragLeave={() => setIsDraggingOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center rounded-[18px] border-2 border-dashed px-6 py-8 text-center transition-colors",
          isDraggingOver
            ? "border-slv-indigo bg-status-indigo-bg/60"
            : "border-[#c7cef0] bg-white/65",
          !canEdit && "opacity-60",
        )}
      >
        <div className="bg-status-indigo-bg text-slv-indigo mb-3 flex h-11 w-11 items-center justify-center rounded-[14px]">
          <ImagePlus className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-slv-text text-sm font-semibold">
          {uploading ? "Uploading photos..." : "Drag & drop property photos here"}
        </p>
        <p className="text-slv-text-muted mt-1 text-xs">
          JPEG, PNG, or WebP up to 10 MB each.
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={!canEdit || uploading}
          aria-label="Upload property photos"
          onChange={(e) => void handleFiles(e.target.files)}
          className="sr-only"
        />
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="mt-4"
          disabled={!canEdit || uploading}
          title={!canEdit ? "Your role does not have permission to edit photos" : undefined}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? "Uploading..." : "Choose files"}
        </Button>
      </div>

      {items.length > 0 ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={items.map((m) => m.id)} strategy={rectSortingStrategy}>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item, idx) => (
                <SortablePhotoCard
                  key={item.id}
                  id={item.id}
                  url={item.public_url}
                  isCover={item.is_cover}
                  canEdit={canEdit}
                  index={idx}
                  total={items.length}
                  onSetCover={() => void handleSetCover(item.id)}
                  onMove={(dir) => handleMove(idx, dir)}
                  onRemove={() => setDeleteTarget(item)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      ) : (
        <p className="text-slv-text-muted text-center text-sm">No photos uploaded yet.</p>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete property photo?"
        description="This will permanently remove the photo from storage."
        confirmLabel="Delete photo"
        destructive
        loading={deleting}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
