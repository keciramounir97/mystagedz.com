import React, { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import {
  Card,
  EmptyState,
  LoadingState,
  PageSection,
  StatusBadge,
} from "../../components/AppPrimitives";
import { studentService } from "../../lib/services";
import { useLanguage } from "../../contexts/LanguageContext";
import {
  Building2,
  MapPin,
  Clock,
  User,
  Briefcase,
  X,
  ExternalLink,
} from "lucide-react";

export default function StudentOffersPage() {
  const { t } = useLanguage();
  const [offers, setOffers] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOffer, setSelectedOffer] = useState<any | null>(null);

  const load = () => {
    setLoading(true);
    Promise.all([
      studentService.getOffers(),
      studentService.getOfferApplications(),
    ])
      .then(([offerRows, applicationRows]) => {
        setOffers(offerRows || []);
        setApplications(applicationRows || []);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const appliedMap = useMemo(
    () =>
      new Map(
        applications.map((application) => [application.offerId, application]),
      ),
    [applications],
  );

  const applyToOffer = async (offerId: number) => {
    try {
      await studentService.applyToOffer(offerId, {});
      toast.success(t("request_saved"));
      load();
    } catch (error: any) {
      toast.error(error?.message || t("unable_save_request"));
    }
  };

  if (loading) {
    return <LoadingState label={t("loading")} />;
  }

  return (
    <>
      <PageSection title={t("offers")} description={t("student_offers_desc")}>
        {offers.length === 0 ? (
          <EmptyState
            title={t("no_offers")}
            description={t("offers_appear_here")}
          />
        ) : (
          <div className="offers-grid">
            {offers.map((offer) => {
              const application = appliedMap.get(offer.id);
              return (
                <Card key={offer.id} className="offer-card-modern">
                  <div className="offer-card-header">
                    <div className="offer-icon">
                      <Briefcase size={24} />
                    </div>
                    <StatusBadge value={application?.status || offer.status} />
                  </div>
                  <h3 className="offer-title">{offer.title}</h3>
                  <p className="offer-description">
                    {offer.description || t("no_description")}
                  </p>
                  <div className="offer-details">
                    <div className="offer-detail-item">
                      <Building2 size={16} />
                      <span>{offer.department}</span>
                    </div>
                    <div className="offer-detail-item">
                      <MapPin size={16} />
                      <span>{offer.location}</span>
                    </div>
                    <div className="offer-detail-item">
                      <Clock size={16} />
                      <span>{offer.duration}</span>
                    </div>
                    <div className="offer-detail-item">
                      <User size={16} />
                      <span>{offer.supervisorName || t("not_assigned")}</span>
                    </div>
                  </div>
                  <div className="offer-card-footer">
                    {offer.externalLink && (
                      <a
                        href={offer.externalLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="button button-secondary"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <ExternalLink size={16} />
                        {t("view_offer_link")}
                      </a>
                    )}
                    <button
                      className="button button-secondary"
                      onClick={() => setSelectedOffer(offer)}
                    >
                      {t("view_details")}
                    </button>
                    {application ? (
                      <span className="application-status">
                        {application.assignedSupervisorName
                          ? `${t("encadreur")}: ${
                              application.assignedSupervisorName
                            }`
                          : t("application_sent_desc")}
                      </span>
                    ) : (
                      <button
                        className="button button-primary"
                        onClick={() => void applyToOffer(offer.id)}
                      >
                        {t("apply_offer")}
                      </button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </PageSection>

      <PageSection
        title={t("student_request")}
        description={t("student_offer_applications_desc")}
      >
        {applications.length === 0 ? (
          <EmptyState
            title={t("empty")}
            description={t("student_offer_applications_desc")}
          />
        ) : (
          <Card>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{t("offers")}</th>
                    <th>{t("department")}</th>
                    <th>{t("status")}</th>
                    <th>{t("encadreur")}</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((application) => (
                    <tr key={application.id}>
                      <td>{application.offerTitle}</td>
                      <td>{application.department}</td>
                      <td>
                        <StatusBadge value={application.status} />
                      </td>
                      <td>{application.assignedSupervisorName || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </PageSection>

      {selectedOffer && (
        <div className="modal-overlay" onClick={() => setSelectedOffer(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{selectedOffer.title}</h2>
              <button
                className="modal-close"
                onClick={() => setSelectedOffer(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div className="offer-detail-row">
                <strong>{t("department")}:</strong>
                <span>{selectedOffer.department}</span>
              </div>
              <div className="offer-detail-row">
                <strong>{t("location")}:</strong>
                <span>{selectedOffer.location}</span>
              </div>
              <div className="offer-detail-row">
                <strong>{t("type")}:</strong>
                <span>{selectedOffer.type}</span>
              </div>
              <div className="offer-detail-row">
                <strong>{t("duration")}:</strong>
                <span>{selectedOffer.duration}</span>
              </div>
              <div className="offer-detail-row">
                <strong>{t("encadreur")}:</strong>
                <span>{selectedOffer.supervisorName || t("not_assigned")}</span>
              </div>
              <div className="offer-detail-row">
                <strong>{t("description")}:</strong>
                <p>{selectedOffer.description || t("no_description")}</p>
              </div>
              <div className="offer-detail-row">
                <strong>{t("seats")}:</strong>
                <span>{selectedOffer.seats || t("unlimited")}</span>
              </div>
            </div>
            <div className="modal-footer">
              {!appliedMap.get(selectedOffer.id) && (
                <button
                  className="button button-primary"
                  onClick={() => {
                    void applyToOffer(selectedOffer.id);
                    setSelectedOffer(null);
                  }}
                >
                  {t("apply_offer")}
                </button>
              )}
              <button
                className="button button-secondary"
                onClick={() => setSelectedOffer(null)}
              >
                {t("close")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
