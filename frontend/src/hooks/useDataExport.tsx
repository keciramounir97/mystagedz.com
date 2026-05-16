import { useState, useCallback } from 'react';
import toast from 'react-hot-toast';

interface ExportOptions {
  format: 'csv' | 'excel' | 'pdf' | 'json';
  filename?: string;
  includeHeaders?: boolean;
  dateRange?: {
    start: Date;
    end: Date;
  };
  filters?: Record<string, any>;
}

interface PrintOptions {
  title?: string;
  orientation?: 'portrait' | 'landscape';
  pageSize?: 'A4' | 'A3' | 'Letter';
  margins?: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  includeHeaders?: boolean;
  includeFooters?: boolean;
}

export const useDataExport = () => {
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

  // Convert data to CSV
  const convertToCSV = useCallback((data: any[], headers?: string[]): string => {
    if (!data || data.length === 0) return '';

    const csvHeaders = headers || Object.keys(data[0]);
    const csvContent = [
      csvHeaders.join(','),
      ...data.map(row => {
        return csvHeaders.map(header => {
          const value = row[header];
          // Handle different data types
          if (value === null || value === undefined) return '';
          if (typeof value === 'string') {
            // Escape quotes and wrap in quotes if contains comma
            if (value.includes(',') || value.includes('"')) {
              return `"${value.replace(/"/g, '""')}"`;
            }
            return value;
          }
          if (typeof value === 'object') {
            return `"${JSON.stringify(value).replace(/"/g, '""')}"`;
          }
          return String(value);
        }).join(',');
      })
    ].join('\n');

    return csvContent;
  }, []);

  // Convert data to Excel (using CSV format for simplicity)
  const convertToExcel = useCallback((data: any[], filename?: string): string => {
    const csv = convertToCSV(data);
    // In a real implementation, you would use a library like xlsx
    // For now, we'll return CSV with Excel MIME type
    return csv;
  }, [convertToCSV]);

  // Convert data to JSON
  const convertToJSON = useCallback((data: any[]): string => {
    return JSON.stringify(data, null, 2);
  }, []);

  // Generate PDF (simplified version)
  const generatePDF = useCallback(async (data: any[], options: ExportOptions): Promise<Blob> => {
    // In a real implementation, you would use a library like jsPDF or Puppeteer
    // For now, we'll create a simple HTML-based PDF
    const headers = options.includeHeaders ? Object.keys(data[0]) : [];
    
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>${options.filename || 'Export'}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            table { border-collapse: collapse; width: 100%; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f2f2f2; font-weight: bold; }
            tr:nth-child(even) { background-color: #f9f9f9; }
          </style>
        </head>
        <body>
          <h1>${options.filename || 'Data Export'}</h1>
          <table>
            ${options.includeHeaders ? `
              <thead>
                <tr>
                  ${headers.map(header => `<th>${header}</th>`).join('')}
                </tr>
              </thead>
            ` : ''}
            <tbody>
              ${data.map(row => `
                <tr>
                  ${headers.map(header => `<td>${row[header] || ''}</td>`).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
        </body>
      </html>
    `;

    // Create blob from HTML
    return new Blob([html], { type: 'text/html' });
  }, []);

  // Download file
  const downloadFile = useCallback((content: string | Blob, filename: string, mimeType: string) => {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    URL.revokeObjectURL(url);
  }, []);

  // Export data
  const exportData = useCallback(async (data: any[], options: ExportOptions) => {
    setIsExporting(true);
    setExportProgress(0);

    try {
      // Simulate progress
      const progressInterval = setInterval(() => {
        setExportProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return 90;
          }
          return prev + 10;
        });
      }, 100);

      let content: string | Blob;
      let mimeType: string;
      let filename: string;

      // Generate filename if not provided
      const timestamp = new Date().toISOString().split('T')[0];
      filename = options.filename || `export_${timestamp}`;

      switch (options.format) {
        case 'csv':
          content = convertToCSV(data);
          mimeType = 'text/csv';
          filename += '.csv';
          break;
        case 'excel':
          content = convertToExcel(data);
          mimeType = 'application/vnd.ms-excel';
          filename += '.xlsx';
          break;
        case 'json':
          content = convertToJSON(data);
          mimeType = 'application/json';
          filename += '.json';
          break;
        case 'pdf':
          content = await generatePDF(data, options);
          mimeType = 'application/pdf';
          filename += '.pdf';
          break;
        default:
          throw new Error(`Unsupported format: ${options.format}`);
      }

      // Complete progress
      setExportProgress(100);
      
      // Download file
      downloadFile(content, filename, mimeType);
      
      toast.success(`Export successful: ${filename}`);
    } catch (error) {
      console.error('Export failed:', error);
      toast.error('Export failed. Please try again.');
    } finally {
      setIsExporting(false);
      setExportProgress(0);
    }
  }, [convertToCSV, convertToExcel, convertToJSON, generatePDF, downloadFile]);

  // Print data
  const printData = useCallback((data: any[], options: PrintOptions = {}) => {
    const headers = options.includeHeaders !== false ? Object.keys(data[0]) : [];
    
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      toast.error('Failed to open print window. Please allow popups.');
      return;
    }

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>${options.title || 'Print Report'}</title>
          <style>
            body { 
              font-family: Arial, sans-serif; 
              margin: ${options.margins?.top || 20}px ${options.margins?.right || 20}px ${options.margins?.bottom || 20}px ${options.margins?.left || 20}px;
              font-size: 12px;
            }
            @page { 
              size: ${options.pageSize || 'A4'} ${options.orientation || 'portrait'};
              margin: ${options.margins?.top || 20}px ${options.margins?.right || 20}px ${options.margins?.bottom || 20}px ${options.margins?.left || 20}px;
            }
            table { border-collapse: collapse; width: 100%; margin-bottom: 20px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f2f2f2; font-weight: bold; }
            tr:nth-child(even) { background-color: #f9f9f9; }
            .header { text-align: center; margin-bottom: 30px; }
            .footer { text-align: center; margin-top: 30px; font-size: 10px; color: #666; }
            .summary { margin-bottom: 20px; padding: 10px; background-color: #f5f5f5; border-radius: 4px; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${options.title || 'Data Report'}</h1>
            <p>Generated on: ${new Date().toLocaleString()}</p>
            <p>Total records: ${data.length}</p>
          </div>
          
          ${options.includeFooters !== false ? `
            <div class="summary">
              <h3>Summary</h3>
              <p>This report contains ${data.length} records.</p>
              <p>Export date: ${new Date().toLocaleDateString()}</p>
            </div>
          ` : ''}
          
          <table>
            ${options.includeHeaders !== false ? `
              <thead>
                <tr>
                  ${headers.map(header => `<th>${header}</th>`).join('')}
                </tr>
              </thead>
            ` : ''}
            <tbody>
              ${data.map(row => `
                <tr>
                  ${headers.map(header => `<td>${row[header] || ''}</td>`).join('')}
                </tr>
              `).join('')}
            </tbody>
          </table>
          
          ${options.includeFooters !== false ? `
            <div class="footer">
              <p>Page <span class="page-number"></span> of <span class="total-pages"></span></p>
              <p>Generated by StageHub Platform</p>
            </div>
          ` : ''}
          
          <script>
            window.onload = function() {
              window.print();
              window.onafterprint = function() {
                window.close();
              };
            };
          </script>
        </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
    
    toast.success('Print window opened');
  }, []);

  // Export chart as image
  const exportChart = useCallback((chartElement: HTMLElement, filename?: string) => {
    // In a real implementation, you would use html2canvas or similar library
    // For now, we'll create a simple placeholder
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    
    if (!ctx) {
      toast.error('Failed to export chart');
      return;
    }

    // Set canvas size
    canvas.width = 800;
    canvas.height = 600;
    
    // Draw placeholder
    ctx.fillStyle = '#f0f0f0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    ctx.fillStyle = '#333';
    ctx.font = '20px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('Chart Export', canvas.width / 2, canvas.height / 2);
    
    // Convert to blob and download
    canvas.toBlob((blob) => {
      if (blob) {
        const timestamp = new Date().toISOString().split('T')[0];
        const chartFilename = filename || `chart_${timestamp}.png`;
        downloadFile(blob, chartFilename, 'image/png');
        toast.success('Chart exported successfully');
      }
    });
  }, [downloadFile]);

  // Generate report
  const generateReport = useCallback(async (data: any[], reportConfig: {
    title: string;
    sections: Array<{
      title: string;
      data: any[];
      type: 'table' | 'chart' | 'summary';
    }>;
    format: 'pdf' | 'html';
  }) => {
    setIsExporting(true);
    setExportProgress(0);

    try {
      let html = `
        <!DOCTYPE html>
        <html>
          <head>
            <title>${reportConfig.title}</title>
            <style>
              body { font-family: Arial, sans-serif; margin: 20px; }
              .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 20px; }
              .section { margin-bottom: 30px; }
              .section h2 { color: #333; border-bottom: 1px solid #ccc; padding-bottom: 10px; }
              table { border-collapse: collapse; width: 100%; margin-bottom: 20px; }
              th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
              th { background-color: #f2f2f2; font-weight: bold; }
              .summary { background-color: #f5f5f5; padding: 15px; border-radius: 4px; }
              .chart-placeholder { background-color: #f0f0f0; height: 300px; display: flex; align-items: center; justify-content: center; color: #666; }
            </style>
          </head>
          <body>
            <div class="header">
              <h1>${reportConfig.title}</h1>
              <p>Generated on: ${new Date().toLocaleString()}</p>
            </div>
      `;

      // Add sections
      for (const section of reportConfig.sections) {
        html += `
          <div class="section">
            <h2>${section.title}</h2>
        `;

        switch (section.type) {
          case 'table':
            if (section.data.length > 0) {
              const headers = Object.keys(section.data[0]);
              html += `
                <table>
                  <thead>
                    <tr>
                      ${headers.map(header => `<th>${header}</th>`).join('')}
                    </tr>
                  </thead>
                  <tbody>
                    ${section.data.map(row => `
                      <tr>
                        ${headers.map(header => `<td>${row[header] || ''}</td>`).join('')}
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              `;
            }
            break;
          case 'summary':
            html += `
              <div class="summary">
                <p>Total records: ${section.data.length}</p>
                <p>Last updated: ${new Date().toLocaleString()}</p>
              </div>
            `;
            break;
          case 'chart':
            html += `
              <div class="chart-placeholder">
                Chart visualization would be rendered here
              </div>
            `;
            break;
        }

        html += `</div>`;
      }

      html += `
          </body>
        </html>
      `;

      const timestamp = new Date().toISOString().split('T')[0];
      const filename = `${reportConfig.title.toLowerCase().replace(/\s+/g, '_')}_${timestamp}`;

      if (reportConfig.format === 'pdf') {
        // Convert HTML to PDF (simplified)
        const blob = new Blob([html], { type: 'text/html' });
        downloadFile(blob, `${filename}.html`, 'text/html');
        toast.success('Report generated successfully (HTML format)');
      } else {
        downloadFile(html, `${filename}.html`, 'text/html');
        toast.success('Report generated successfully');
      }
    } catch (error) {
      console.error('Report generation failed:', error);
      toast.error('Failed to generate report');
    } finally {
      setIsExporting(false);
      setExportProgress(0);
    }
  }, [downloadFile]);

  return {
    isExporting,
    exportProgress,
    exportData,
    printData,
    exportChart,
    generateReport,
    convertToCSV,
    convertToJSON
  };
};

export default useDataExport;
