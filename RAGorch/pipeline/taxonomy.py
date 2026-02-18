"""Document taxonomy for medicolegal bundle classification.

Defines the hierarchical classification system for sub-documents within bundles:
- Category (top level): CLINICAL_RECORDS, DIAGNOSTIC, CORRESPONDENCE, LEGAL, ADMINISTRATIVE
- Type (second level): e.g., HOSPITAL, RADIOLOGY, etc.
- Subtype (third level): e.g., discharge_summary, radiologist_report, etc.
- Specialty (attribute): Medical specialty for applicable document types
- Practitioner (attribute): Doctor name if detected
"""
from __future__ import annotations

from enum import Enum
from typing import Dict, List, Optional, Set

from pydantic import BaseModel


class DocumentCategory(str, Enum):
    """Top-level document categories."""
    CLINICAL_RECORDS = "CLINICAL_RECORDS"
    DIAGNOSTIC = "DIAGNOSTIC"
    CORRESPONDENCE = "CORRESPONDENCE"
    LEGAL = "LEGAL"
    ADMINISTRATIVE = "ADMINISTRATIVE"


class ClinicalType(str, Enum):
    """Types within CLINICAL_RECORDS category."""
    HOSPITAL = "HOSPITAL"
    OUTPATIENT = "OUTPATIENT"
    ALLIED_HEALTH = "ALLIED_HEALTH"


class DiagnosticType(str, Enum):
    """Types within DIAGNOSTIC category."""
    RADIOLOGY = "RADIOLOGY"
    PATHOLOGY = "PATHOLOGY"
    OTHER_INVESTIGATIONS = "OTHER_INVESTIGATIONS"


class MedicalSpecialty(str, Enum):
    """Medical specialties for applicable document types."""
    ORTHOPAEDIC_SURGERY = "orthopaedic_surgery"
    PSYCHIATRY = "psychiatry"
    NEUROLOGY = "neurology"
    GENERAL_PRACTICE = "general_practice"
    PAIN_MEDICINE = "pain_medicine"
    REHABILITATION_MEDICINE = "rehabilitation_medicine"
    RHEUMATOLOGY = "rheumatology"
    NEUROSURGERY = "neurosurgery"
    CARDIOLOGY = "cardiology"
    GASTROENTEROLOGY = "gastroenterology"
    RESPIRATORY_MEDICINE = "respiratory_medicine"
    ONCOLOGY = "oncology"
    OPHTHALMOLOGY = "ophthalmology"
    ENT = "ent"
    DERMATOLOGY = "dermatology"
    UROLOGY = "urology"
    OBSTETRICS_GYNAECOLOGY = "obstetrics_gynaecology"
    PAEDIATRICS = "paediatrics"
    GERIATRICS = "geriatrics"
    EMERGENCY_MEDICINE = "emergency_medicine"
    ANAESTHETICS = "anaesthetics"
    RADIOLOGY = "radiology"
    PATHOLOGY = "pathology"
    OTHER = "other"


# Subtypes for each category/type combination
CLINICAL_HOSPITAL_SUBTYPES = [
    "admission_record",
    "discharge_summary",
    "progress_notes",
    "operation_report",
    "emergency_record",
]

CLINICAL_OUTPATIENT_SUBTYPES = [
    "consultation_notes",
    "follow_up_notes",
    "progress_report",
    "treatment_record",
]

CLINICAL_ALLIED_HEALTH_SUBTYPES = [
    "physiotherapy",
    "psychology",
    "occupational_therapy",
    "other",
]

DIAGNOSTIC_RADIOLOGY_SUBTYPES = [
    "radiologist_report",
    "imaging_only",
    "xray",
    "ct",
    "mri",
    "ultrasound",
]

DIAGNOSTIC_PATHOLOGY_SUBTYPES = [
    "blood_test",
    "histology",
    "microbiology",
]

DIAGNOSTIC_OTHER_SUBTYPES = [
    "ecg",
    "nerve_conduction",
    "sleep_study",
    "other",
]

CORRESPONDENCE_SUBTYPES = [
    "referral_letter",
    "gp_letter",
    "specialist_letter",
    "hospital_letter",
    "insurance_correspondence",
    "legal_correspondence",
    "other",
]

LEGAL_SUBTYPES = [
    "letter_of_instruction",
    "ime",
    "other_ml_report",
    "treating_doctor_report",
    "witness_statement",
    "medical_certificate",
    "court_document",
    "other",
]

ADMINISTRATIVE_SUBTYPES = [
    "consent_form",
    "insurance_claim",
    "cover_sheet",
    "identification",
    "other",
]

# Subtypes that require specialty extraction
SPECIALTY_REQUIRED_SUBTYPES: Set[str] = {
    # Outpatient records
    "consultation_notes",
    "follow_up_notes",
    "progress_report",
    "treatment_record",
    # Correspondence
    "specialist_letter",
    # Legal/ML
    "ime",
    "other_ml_report",
    "treating_doctor_report",
}

# Human-readable display names for subtypes
SUBTYPE_DISPLAY_NAMES: Dict[str, str] = {
    # Clinical - Hospital
    "admission_record": "Admission Record",
    "discharge_summary": "Discharge Summary",
    "progress_notes": "Progress Notes",
    "operation_report": "Operation Report",
    "emergency_record": "Emergency Record",
    # Clinical - Outpatient
    "consultation_notes": "Consultation Notes",
    "follow_up_notes": "Follow-up Notes",
    "progress_report": "Progress Report",
    "treatment_record": "Treatment Record",
    # Clinical - Allied Health
    "physiotherapy": "Physiotherapy",
    "psychology": "Psychology",
    "occupational_therapy": "Occupational Therapy",
    # Diagnostic - Radiology
    "radiologist_report": "Radiologist Report",
    "imaging_only": "Imaging Only",
    "xray": "X-ray",
    "ct": "CT Scan",
    "mri": "MRI",
    "ultrasound": "Ultrasound",
    # Diagnostic - Pathology
    "blood_test": "Blood Test Results",
    "histology": "Histology Report",
    "microbiology": "Microbiology Report",
    # Diagnostic - Other
    "ecg": "ECG",
    "nerve_conduction": "Nerve Conduction Study",
    "sleep_study": "Sleep Study",
    # Correspondence
    "referral_letter": "Referral Letter",
    "gp_letter": "GP Letter",
    "specialist_letter": "Specialist Letter",
    "hospital_letter": "Hospital Letter",
    "insurance_correspondence": "Insurance Correspondence",
    "legal_correspondence": "Legal Correspondence",
    # Legal
    "letter_of_instruction": "Letter of Instruction",
    "ime": "Independent Medical Examination",
    "other_ml_report": "Medicolegal Report",
    "treating_doctor_report": "Treating Doctor's Report",
    "witness_statement": "Witness Statement",
    "medical_certificate": "Medical Certificate",
    "court_document": "Court Document",
    # Administrative
    "consent_form": "Consent Form",
    "insurance_claim": "Insurance Claim",
    "cover_sheet": "Cover Sheet / Index",
    "identification": "Identification Document",
    # Generic
    "other": "Other",
}

# Human-readable display names for specialties
SPECIALTY_DISPLAY_NAMES: Dict[str, str] = {
    "orthopaedic_surgery": "Orthopaedic Surgery",
    "psychiatry": "Psychiatry",
    "neurology": "Neurology",
    "general_practice": "General Practice",
    "pain_medicine": "Pain Medicine",
    "rehabilitation_medicine": "Rehabilitation Medicine",
    "rheumatology": "Rheumatology",
    "neurosurgery": "Neurosurgery",
    "cardiology": "Cardiology",
    "gastroenterology": "Gastroenterology",
    "respiratory_medicine": "Respiratory Medicine",
    "oncology": "Oncology",
    "ophthalmology": "Ophthalmology",
    "ent": "ENT",
    "dermatology": "Dermatology",
    "urology": "Urology",
    "obstetrics_gynaecology": "Obstetrics & Gynaecology",
    "paediatrics": "Paediatrics",
    "geriatrics": "Geriatrics",
    "emergency_medicine": "Emergency Medicine",
    "anaesthetics": "Anaesthetics",
    "radiology": "Radiology",
    "pathology": "Pathology",
    "other": "Other",
}


def get_display_name(
    subtype: str,
    specialty: Optional[str] = None,
    practitioner: Optional[str] = None,
) -> str:
    """
    Generate a human-readable display name for a document classification.
    
    Examples:
        - "Discharge Summary"
        - "IME - Orthopaedic Surgery"
        - "Specialist Letter - Psychiatry - Dr Smith"
    """
    base_name = SUBTYPE_DISPLAY_NAMES.get(subtype, subtype.replace("_", " ").title())
    
    parts = [base_name]
    
    if specialty:
        specialty_name = SPECIALTY_DISPLAY_NAMES.get(specialty, specialty.replace("_", " ").title())
        parts.append(specialty_name)
    
    if practitioner:
        parts.append(practitioner)
    
    return " - ".join(parts)


def requires_specialty(subtype: str) -> bool:
    """Check if a subtype requires specialty extraction."""
    return subtype in SPECIALTY_REQUIRED_SUBTYPES


def get_all_subtypes() -> List[str]:
    """Get a flat list of all valid subtypes."""
    return (
        CLINICAL_HOSPITAL_SUBTYPES +
        CLINICAL_OUTPATIENT_SUBTYPES +
        CLINICAL_ALLIED_HEALTH_SUBTYPES +
        DIAGNOSTIC_RADIOLOGY_SUBTYPES +
        DIAGNOSTIC_PATHOLOGY_SUBTYPES +
        DIAGNOSTIC_OTHER_SUBTYPES +
        CORRESPONDENCE_SUBTYPES +
        LEGAL_SUBTYPES +
        ADMINISTRATIVE_SUBTYPES
    )


def get_all_specialties() -> List[str]:
    """Get a list of all valid specialty values."""
    return [s.value for s in MedicalSpecialty]


def validate_classification(
    category: str,
    doc_type: str,
    subtype: str,
    specialty: Optional[str] = None,
) -> List[str]:
    """
    Validate a classification and return a list of warnings (empty if valid).
    
    Does not raise exceptions - just returns warnings for logging.
    """
    warnings = []
    
    # Check category is valid
    valid_categories = [c.value for c in DocumentCategory]
    if category not in valid_categories:
        warnings.append(f"Unknown category: {category}")
    
    # Check subtype is in our known list
    all_subtypes = get_all_subtypes()
    if subtype not in all_subtypes:
        warnings.append(f"Unknown subtype: {subtype}")
    
    # Check specialty is required but missing
    if requires_specialty(subtype) and not specialty:
        warnings.append(f"Specialty recommended for subtype: {subtype}")
    
    # Check specialty is valid if provided
    if specialty:
        valid_specialties = get_all_specialties()
        if specialty not in valid_specialties:
            warnings.append(f"Unknown specialty: {specialty}")
    
    return warnings


__all__ = [
    "DocumentCategory",
    "ClinicalType",
    "DiagnosticType",
    "MedicalSpecialty",
    "CLINICAL_HOSPITAL_SUBTYPES",
    "CLINICAL_OUTPATIENT_SUBTYPES",
    "CLINICAL_ALLIED_HEALTH_SUBTYPES",
    "DIAGNOSTIC_RADIOLOGY_SUBTYPES",
    "DIAGNOSTIC_PATHOLOGY_SUBTYPES",
    "DIAGNOSTIC_OTHER_SUBTYPES",
    "CORRESPONDENCE_SUBTYPES",
    "LEGAL_SUBTYPES",
    "ADMINISTRATIVE_SUBTYPES",
    "SPECIALTY_REQUIRED_SUBTYPES",
    "SUBTYPE_DISPLAY_NAMES",
    "SPECIALTY_DISPLAY_NAMES",
    "get_display_name",
    "requires_specialty",
    "get_all_subtypes",
    "get_all_specialties",
    "validate_classification",
]
