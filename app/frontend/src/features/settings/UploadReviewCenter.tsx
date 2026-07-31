import { CheckCircle2, Plus, UploadCloud } from "lucide-react";
import { useEffect, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";

import { activateReportUpload, fetchReportUploads, registerReportUpload, ReportUploadRecord, uploadReportFile } from "../../api";

interface UploadReviewCenterProps {
  canReviewReports: boolean;
  onMessage: (message: string) => void;
}

export function UploadReviewCenter({ canReviewReports, onMessage }: UploadReviewCenterProps) {
  const [uploads, setUploads] = useState<ReportUploadRecord[]>([]);
  const [uploadPath, setUploadPath] = useState("");
  const [isRegisteringUpload, setIsRegisteringUpload] = useState(false);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);
  const [activatingUploadId, setActivatingUploadId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!canReviewReports) {
      setUploads([]);
      return () => {
        cancelled = true;
      };
    }
    fetchReportUploads()
      .then((response) => {
        if (!cancelled) setUploads(response);
      })
      .catch((error: Error) => {
        if (!cancelled) onMessage(`上传版本读取失败：${error.message}`);
      });
    return () => {
      cancelled = true;
    };
  }, [canReviewReports, onMessage]);

  async function refreshUploads() {
    if (!canReviewReports) return;
    const response = await fetchReportUploads();
    setUploads(response);
  }

  async function registerUpload() {
    if (!uploadPath.trim()) {
      onMessage("请先填写本机或内网 Excel 报表路径。");
      return;
    }
    setIsRegisteringUpload(true);
    try {
      const response = await registerReportUpload(uploadPath.trim());
      await refreshUploads();
      setUploadPath("");
      onMessage(`已登记 ${response.period_key ?? "待识别"} 报表，状态为待复核。`);
    } catch (error) {
      onMessage(error instanceof Error ? `登记失败：${error.message}` : "登记失败。");
    } finally {
      setIsRegisteringUpload(false);
    }
  }

  async function uploadFile(file: File | null) {
    if (!file) return;
    setIsUploadingFile(true);
    try {
      const response = await uploadReportFile(file);
      await refreshUploads();
      onMessage(`已上传 ${response.file_name}，识别期间 ${response.period_key ?? "待复核"}，状态为待复核。`);
    } catch (error) {
      onMessage(error instanceof Error ? `上传失败：${error.message}` : "上传失败。");
    } finally {
      setIsUploadingFile(false);
      setIsDragActive(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    void uploadFile(event.target.files?.[0] ?? null);
    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    if (!canReviewReports || isUploadingFile) return;
    void uploadFile(event.dataTransfer.files[0] ?? null);
  }

  async function activateUpload(uploadId: number) {
    setActivatingUploadId(uploadId);
    try {
      const response = await activateReportUpload(uploadId);
      await refreshUploads();
      onMessage(`${response.period_key ?? response.file_name} 已设为生效版本，并已刷新指标快照和经营洞察。`);
    } catch (error) {
      onMessage(error instanceof Error ? `设为生效失败：${error.message}` : "设为生效失败。");
    } finally {
      setActivatingUploadId(null);
    }
  }

  return (
    <section className="settings-ops-panel">
      <div>
        <p className="panel-kicker">上传与复核中心</p>
        <h2>报表先登记为待复核版本，确认后才成为生效版本。</h2>
        <p>支持直接拖拽 Excel 上传，也保留本机/内网路径登记；系统会复制文件、识别期间、记录版本状态，避免重复月份静默覆盖。</p>
      </div>
      <label
        className={`upload-dropzone${isDragActive ? " is-active" : ""}${!canReviewReports ? " is-disabled" : ""}`}
        onDragEnter={(event) => {
          event.preventDefault();
          if (canReviewReports) setIsDragActive(true);
        }}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={() => setIsDragActive(false)}
        onDrop={handleDrop}
      >
        <UploadCloud size={28} />
        <strong>{isUploadingFile ? "上传识别中" : "拖拽 Excel 报表到这里"}</strong>
        <span>支持 .xlsx / .xlsm，上传后进入待复核，不会直接覆盖生效版本。</span>
        <input type="file" accept=".xlsx,.xlsm" disabled={!canReviewReports || isUploadingFile} onChange={handleFileChange} />
      </label>
      <div className="upload-review-form">
        <input
          value={uploadPath}
          onChange={(event) => setUploadPath(event.target.value)}
          disabled={!canReviewReports || isRegisteringUpload}
          placeholder="/path/to/26年8月报表.xlsx"
          aria-label="报表文件路径"
        />
        <button className="primary-button icon-button" onClick={registerUpload} disabled={!canReviewReports || isRegisteringUpload}>
          <Plus size={17} />
          <span>{isRegisteringUpload ? "登记中" : "登记报表"}</span>
        </button>
      </div>
      <div className="upload-review-list">
        {uploads.length ? (
          uploads.slice(0, 6).map((upload) => (
            <div className="upload-review-item" key={upload.id}>
              <span>
                <strong>{upload.period_key ?? "待识别期间"}</strong>
                <small>
                  {upload.file_name} · {upload.review_status} · {upload.is_complete ? "完整" : "需复核"}
                </small>
              </span>
              <button
                className="secondary-button icon-button"
                onClick={() => activateUpload(upload.id)}
                disabled={!canReviewReports || upload.review_status === "effective" || activatingUploadId === upload.id}
              >
                <CheckCircle2 size={16} />
                <span>{activatingUploadId === upload.id ? "确认中" : upload.review_status === "effective" ? "已生效" : "设为生效"}</span>
              </button>
            </div>
          ))
        ) : (
          <p className="empty-note">还没有登记的上传版本。财务可先登记本地 Excel，再由老板或财务确认生效。</p>
        )}
      </div>
    </section>
  );
}
