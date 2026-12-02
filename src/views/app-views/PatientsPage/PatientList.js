import React, { useEffect, useMemo, useState } from 'react';
import { interpolate } from 'utils/interpolate';
import { useDispatch, useSelector } from 'react-redux';
import {
  Card,
  Table,
  Input,
  Button,
  Dropdown,
  Menu,
  message,
  Space,
  Typography,
  Tooltip,
  Grid,
  Row,
  Col,
  Avatar,
} from 'antd';
import { PageHeader } from '@ant-design/pro-components';
import {
  EditFilled,
  DeleteOutlined,
  SearchOutlined,
  FormOutlined,
  PlusOutlined,
  UploadOutlined,
  DownloadOutlined,
  DownOutlined,
  UserOutlined,
  PhoneOutlined,
  CalendarOutlined,
} from '@ant-design/icons';
import EllipsisDropdown from 'components/shared-components/EllipsisDropdown';
import Flex from 'components/shared-components/Flex';
import {
  getPatients,
  setPatientPage,
  setOrder,
  setPatientSearch,
  setPatientLocation,
  deletePatient,
} from 'redux/actions/Patient';
import { DEFAULT_PAGINATION_LIMIT, SET_DEFAULT_PAGINATION_LIMIT } from 'constants/ApiConstant';
import { makeSelectPatients } from 'redux/selectors/Patient';
import { makeSelectClinic } from 'redux/selectors/Clinic';
import Modal from 'components/shared-components/Modal';
import utils from 'utils';
import UploaderPatient from './UploaderPatient';
import CopayBulkPayment from './CopayBulkPayment';
import patientService from 'services/PatientService';
import { formatDateByCountry, formatHomeLocationDisplay, formatLocationLabel } from 'utils/helpers';
import ConversationFilters from 'views/app-views/ChatPage/ConversationFilters';
import { FILTER_ATTRIBUTES } from 'constants/ChatConstants';

const { useBreakpoint } = Grid;

const PatientList = ({ showCreate, updatePatient, showPreview }) => {
  const [search, setSearch] = useState('');
  const [patientForDelete, setPatientForDelete] = useState(null);

  const dispatch = useDispatch();
  const screens = utils.getBreakPoint(useBreakpoint());
  const isMobile = !screens.includes('lg');
  const { PASProvider, isPasIntegrated, billing_enabled: userBillingEnabled } = useSelector((state) => state.auth.user || {});
  const pasProvider = PASProvider?.toLowerCase();
  const showNoTimeslotsExport = Boolean(isPasIntegrated) || pasProvider === 'internal';
  const showPatientLocation = pasProvider === 'medbridge' || pasProvider === 'internal';
  const showPatientLocationFilter = pasProvider !== 'emis';
  const clinic = useSelector(makeSelectClinic());
  const billingEnabled = Boolean(clinic?.billing_enabled ?? userBillingEnabled);
  const [isUploadCompleted, setIsUploadCompleted] = useState(false);
  const [patientLocationOptions, setPatientLocationOptions] = useState([]);
  const { count, patients, loading, page, location } = useSelector(makeSelectPatients());
  const disablePatientDelete =
    clinic?.disable_patient_delete_resolved === true ||
    clinic?.disable_patient_delete === true;

  useEffect(() => {
    dispatch(getPatients());
  }, [dispatch, isUploadCompleted]);

  useEffect(() => {
    if (!showPatientLocationFilter) {
      setPatientLocationOptions([]);
      return undefined;
    }

    let cancelled = false;
    patientService
      .getPatientLocations()
      .then(({ data }) => {
        if (cancelled) return;
        const options = (Array.isArray(data) ? data : [])
          .filter((item) => item?.location_id)
          .map((item) => {
            const id = String(item.location_id);
            return {
              value: id,
              label: formatLocationLabel(item, id),
            };
          });
        setPatientLocationOptions(options);
      })
      .catch(() => {
        if (!cancelled) setPatientLocationOptions([]);
      });

    return () => {
      cancelled = true;
    };
  }, [showPatientLocationFilter]);

  const locationFilters = useMemo(
    () => (
      location
        ? [{ attribute: FILTER_ATTRIBUTES.LOCATION, values: [String(location)] }]
        : []
    ),
    [location]
  );

  const handleLocationFilters = (next) => {
    const entry = (next || []).find(
      (filter) => filter.attribute === FILTER_ATTRIBUTES.LOCATION
    );
    dispatch(setPatientLocation(entry?.values?.[0] || ''));
  };

  // Callback to set upload completion status
  const handleUploadCompletion = () => {
    setIsUploadCompleted(prev => !prev);  // Toggle state to rerun useEffect
  };

  // Callback to set upload completion status
  const saveDownload = (data, filename, type) => {
    const blob = new Blob([data], { type });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  const downloadNotOnWhatsapp = async () => {
    try {
      const res = await patientService.postDownloadPatientsNotOnWhatsapp();
      saveDownload(res.data, 'patients_not_on_whatsapp.txt', 'text/plain');
    } catch (error) {
      message.error('Failed to download');
    }
  };

  const downloadNoTimeslots = async () => {
    try {
      const res = await patientService.downloadPatientsNoTimeslots();
      if (res.status === 204) {
        message.info('No patients are waiting on timeslots');
        return;
      }
      saveDownload(res.data, 'patients_no_appointment_timeslots.csv', 'text/csv');
    } catch (error) {
      if (error?.response?.status === 204) {
        message.info('No patients are waiting on timeslots');
        return;
      }
      message.error('Failed to download');
    }
  };

  const exportMenuItems = [
    {
      key: 'unsuccessful-invites',
      label: 'Unsuccessful invites',
      onClick: downloadNotOnWhatsapp,
    },
    ...(showNoTimeslotsExport
      ? [{
          key: 'no-timeslots',
          label: 'No appointment timeslots',
          onClick: downloadNoTimeslots,
        }]
      : []),
  ];
  const tableColumns = [
    {
      title: "First name",
      dataIndex: 'first_name',
      render: (firstName) => <span>{firstName}</span>,
      sorter: true,
    },
    {
      title: "Last name",
      dataIndex: 'last_name',
      render: (lastName) => <span>{lastName}</span>,
      sorter: true,
    },
    {
      title: "Phone number",
      dataIndex: 'phone_number',
      render: (phoneNumber) => <span>{phoneNumber}</span>,
      sorter: true,
      responsive: ['md'], // Hide on mobile
    },
    ...(showPatientLocation
      ? [
          {
            title: "Location",
            dataIndex: 'home_location',
            render: (homeLocation) => <span>{formatHomeLocationDisplay(homeLocation)}</span>,
            responsive: ['lg'],
          },
        ]
      : []),
    {
      title: "Last appointment",
      dataIndex: 'last_appointment',
      render: (lastAppointment) => (
        <span>
          {lastAppointment
            ? formatDateByCountry(lastAppointment, clinic?.country)
            : '-'}
        </span>
      ),
      sorter: true,
      responsive: ['lg'], // Hide on mobile and tablet
    },
    // {
    //   title: '',
    //   dataIndex: 'actions',
    //   render: (_, elm) => (
    //     <div className="text-right">
    //       <EllipsisDropdown menu={dropdownMenu(elm)} />
    //     </div>
    //   ),
    // },
    {
      title: '',
      dataIndex: 'actions',
      render: (_, row) => (
        <div className="text-right">
          <Space>
            <Tooltip title={"Edit patient"}>
              <Button
                icon={<FormOutlined />}
                onClick={(e) => {
                  e.stopPropagation();
                  updatePatient(row.id);
                }}
                size="small"
              />
            </Tooltip>
            {!disablePatientDelete && (
              <Tooltip title={"Delete patient"}>
                <Button
                  icon={<DeleteOutlined />}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPatientForDelete(row);
                  }}
                  size="small"
                />
              </Tooltip>
            )}
          </Space>
        </div>
      ),
    },
  ];

  const handleSearch = (e) => {
    e.preventDefault();
    dispatch(setPatientSearch(search));
  };

  const handlePaginationChange = (page) => {
    dispatch(setPatientPage(page));
  };
  const handlePaginationSizeChange = (current, size) => {
    SET_DEFAULT_PAGINATION_LIMIT(size)
  };

  const handleChange = (_, __, sortInfo, e) => {
    if (e.action === 'sort') dispatch(setOrder(sortInfo));
  };

  const afterDelete = () => {
    setPatientForDelete(null);
    message.success("Patient deleted");
  };

  const handleDelete = () => {
    dispatch(deletePatient({ data: patientForDelete.id, afterDelete }));
  };

  // Mobile Card View Component
  const PatientCard = ({ patient }) => (
    <Card
      hoverable
      onClick={() => showPreview(patient.id)}
      styles={{ body: { padding: '16px' } }}
      style={{ height: '100%', borderRadius: '8px' }}
    >
      <Space direction="vertical" size="small" style={{ width: '100%' }}>
        <Space align="start" style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space>
            <Avatar icon={<UserOutlined />} size="large" />
            <div>
              <Typography.Text strong style={{ fontSize: '16px', display: 'block' }}>
                {patient.first_name} {patient.last_name}
              </Typography.Text>
              <Space size="small" style={{ marginTop: '4px' }}>
                <PhoneOutlined style={{ fontSize: '12px', color: '#8c8c8c' }} />
                <Typography.Text type="secondary" style={{ fontSize: '12px' }}>
                  {patient.phone_number}
                </Typography.Text>
              </Space>
            </div>
          </Space>
        </Space>

        {showPatientLocation && (
          <Typography.Text type="secondary" style={{ fontSize: '12px' }}>
            {"Location"}: {formatHomeLocationDisplay(patient.home_location)}
          </Typography.Text>
        )}
        {patient.last_appointment && (
          <Space size="small">
            <CalendarOutlined style={{ fontSize: '12px', color: '#8c8c8c' }} />
            <Typography.Text type="secondary" style={{ fontSize: '12px' }}>
              Last: {formatDateByCountry(patient.last_appointment, clinic?.country)}
            </Typography.Text>
          </Space>
        )}

        <Space style={{ width: '100%', justifyContent: 'flex-end', marginTop: '8px' }}>
          <Tooltip title={"Edit patient"}>
            <Button
              icon={<FormOutlined />}
              onClick={(e) => {
                e.stopPropagation();
                updatePatient(patient.id);
              }}
              size="small"
            />
          </Tooltip>
          {!disablePatientDelete && (
            <Tooltip title={"Delete patient"}>
              <Button
                icon={<DeleteOutlined />}
                onClick={(e) => {
                  e.stopPropagation();
                  setPatientForDelete(patient);
                }}
                size="small"
                danger
              />
            </Tooltip>
          )}
        </Space>
      </Space>
    </Card>
  );

  return (
    <div style={{ maxWidth: '100%', overflowX: 'hidden' }}>
      {isMobile ? (
        // Mobile Layout
        <div className="mb-4">
          <Typography.Title level={3} style={{ fontSize: '20px', marginBottom: '16px' }}>
            {"Patients"}
          </Typography.Title>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <form onSubmit={handleSearch} style={{ flex: 1, minWidth: 0 }}>
              <Input
                placeholder={"Search"}
                prefix={<SearchOutlined />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ width: '100%' }}
              />
            </form>
            {showPatientLocationFilter && (
              <div className="patient-list-location-filter">
                <ConversationFilters
                  value={locationFilters}
                  onChange={handleLocationFilters}
                  showStatusFilter={false}
                  patientLocationOptions={patientLocationOptions}
                />
              </div>
            )}
          </div>
          <Space wrap size="small" style={{ width: '100%', display: 'flex', justifyContent: 'flex-start' }}>
            <Tooltip title={"New patient"}>
              <Button
                onClick={showCreate}
                type="primary"
                icon={<PlusOutlined />}
                size="small"
              >
                New
              </Button>
            </Tooltip>
            <UploaderPatient onUploadComplete={handleUploadCompletion} />
            {billingEnabled && <CopayBulkPayment />}
            <Dropdown menu={{ items: exportMenuItems }} trigger={['click']}>
              <Button type="primary" icon={<DownloadOutlined />} size="small">
                Export <DownOutlined />
              </Button>
            </Dropdown>
          </Space>
        </div>
      ) : (
        // Desktop/Tablet Layout
        <div className="mb-4" style={{ paddingTop: '24px' }}>
          <Row gutter={16} align="middle" style={{ marginBottom: '16px' }}>
            <Col flex="auto">
              <Typography.Title level={3} style={{ margin: 0 }}>
                {"Patients"}
              </Typography.Title>
            </Col>
            <Col>
              <Space size="middle">
                <form onSubmit={handleSearch}>
                  <Input
                    placeholder={"Search"}
                    prefix={<SearchOutlined />}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    style={{ width: '200px' }}
                  />
                </form>
            {showPatientLocationFilter && (
              <div className="patient-list-location-filter">
                <ConversationFilters
                  value={locationFilters}
                  onChange={handleLocationFilters}
                  showStatusFilter={false}
                  patientLocationOptions={patientLocationOptions}
                />
              </div>
            )}
                <Button onClick={showCreate} type="primary">
                  {"New patient"}
                </Button>
                <UploaderPatient onUploadComplete={handleUploadCompletion} />
                {billingEnabled && <CopayBulkPayment />}
                <Dropdown menu={{ items: exportMenuItems }} trigger={['click']}>
                  <Button type="primary">
                    Export <DownOutlined />
                  </Button>
                </Dropdown>
              </Space>
            </Col>
          </Row>
        </div>
      )}
      {isMobile ? (
        // Mobile Card Grid View
        <>
          {loading ? (
            <Card loading={loading} />
          ) : (
            <>
              <Row gutter={[12, 12]}>
                {patients.map((patient) => (
                  <Col xs={24} sm={12} key={patient.id}>
                    <PatientCard patient={patient} />
                  </Col>
                ))}
              </Row>
              {count > DEFAULT_PAGINATION_LIMIT && (
                <div style={{ marginTop: '16px', textAlign: 'center' }}>
                  <Space>
                    <Button
                      disabled={page === 1}
                      onClick={() => handlePaginationChange(page - 1)}
                      size="small"
                    >
                      Previous
                    </Button>
                    <Typography.Text>
                      Page {page} of {Math.ceil(count / DEFAULT_PAGINATION_LIMIT)}
                    </Typography.Text>
                    <Button
                      disabled={page >= Math.ceil(count / DEFAULT_PAGINATION_LIMIT)}
                      onClick={() => handlePaginationChange(page + 1)}
                      size="small"
                    >
                      Next
                    </Button>
                  </Space>
                </div>
              )}
            </>
          )}
        </>
      ) : (
        // Desktop Table View
        <Card>
          <div className="table-responsive ant-table-row-pointer">
            <Table
              onRow={(record) => ({
                onClick: () => showPreview(record.id),
              })}
              columns={tableColumns}
              onChange={handleChange}
              dataSource={patients.map((pat) => ({ ...pat, key: pat.id }))}
              pagination={{
                defaultPageSize: DEFAULT_PAGINATION_LIMIT,
                total: count,
                onChange: handlePaginationChange,
                onShowSizeChange: (current, size) => handlePaginationSizeChange(current, size),
                hideOnSinglePage: true,
                current: page,
              }}
              loading={loading}
            />
          </div>
        </Card>
      )}
      <Modal
        title={"Delete patient"}
        description={interpolate("Are you sure you want to delete {label}?", {
          label: patientForDelete
            ? patientForDelete.first_name + ' ' + patientForDelete.last_name
            : '',
        })}
        primaryAction={"Delete"}
        secondaryAction={"Cancel"}
        visible={!!patientForDelete}
        handlePrimaryAction={handleDelete}
        handleSecondaryAction={() => setPatientForDelete(null)}
      />
    </div>
  );
};

export default PatientList;
