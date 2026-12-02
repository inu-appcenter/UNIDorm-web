// components/common/FormField.tsx
import styled from "styled-components";
import { useTranslation } from "react-i18next";
import { ReactNode } from "react";

interface Props {
  label: string;
  required?: boolean;
  description?: string;
  descriptionGray?: string;

  children: ReactNode;
}

export default function FormField({
  label,
  required,
  description,
  descriptionGray,
  children,
}: Props) {
  const { t } = useTranslation("board");
  return (
    <Wrapper>
      <LabelWrapper>
        <Label>
          {label}
          {required && <span className="required"> *</span>}
        </Label>
      </LabelWrapper>

      {description && (
        <Description>
          {description?.split("\n").map((line, index) => (
            <span key={index}>
              {line}
              <br />
            </span>
          ))}
        </Description>
      )}

      {(label === "유형" || label === t("complainWriteExtra.labelType")) && (
        <Description>
          {t("complainWriteExtra.facilityNoticePrefix")}
          <a
            href="https://portal.inu.ac.kr"
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("complainWriteExtra.facilityNoticePortal")}
          </a>
          {t("complainWriteExtra.facilityNoticeMid")}
          <a
            href="https://edumac.kr/mon/index.do?schlType=Univ"
            target="_blank"
            rel="noopener noreferrer"
          >
            EDUFMS
          </a>
          {t("complainWriteExtra.facilityNoticeSuffix")}
        </Description>
      )}

      {descriptionGray && (
        <DescriptionGray>
          {descriptionGray?.split("\n").map((line, index) => (
            <span key={index}>
              {line}
              <br />
            </span>
          ))}
        </DescriptionGray>
      )}

      {children}
    </Wrapper>
  );
}

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
`;

const LabelWrapper = styled.div`
  display: flex;
  flex-direction: row;
  justify-content: space-between;
`;

const Label = styled.label`
  font-weight: 600;

  .required {
    color: red;
  }
`;

const Description = styled.span`
  color: #eb0000;
  font-size: 12px;
  font-style: normal;
  font-weight: 400;
  line-height: normal;

  a {
    color: #0a84ff;
  }
`;

const DescriptionGray = styled.span`
  color: #48484a;
  font-size: 14px;
  font-style: normal;
  font-weight: 400;
  line-height: normal;

  a {
    color: #0a84ff;
  }
`;
